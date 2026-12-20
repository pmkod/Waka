import { resolve } from "node:path";
import type { OpenAPIObject } from "@nestjs/swagger";
import ts from "typescript";

type OpenApiSchema = Record<string, unknown>;

const MAX_TYPE_DEPTH = 10;

function unwrapPromiseType(type: ts.Type, checker: ts.TypeChecker): ts.Type {
	const symbolName = type.getSymbol()?.getName();
	if (symbolName === "Promise" || symbolName === "PromiseLike") {
		const typeRef = type as ts.TypeReference;
		const typeArgs = checker.getTypeArguments(typeRef);
		if (typeArgs.length > 0 && typeArgs[0]) {
			return unwrapPromiseType(typeArgs[0], checker);
		}
	}
	return type;
}

function isUndefinedType(type: ts.Type): boolean {
	return Boolean(type.flags & ts.TypeFlags.Undefined);
}

function isNullType(type: ts.Type): boolean {
	return Boolean(type.flags & ts.TypeFlags.Null);
}

function isVoidType(type: ts.Type): boolean {
	return Boolean(type.flags & ts.TypeFlags.Void);
}

function isBinaryType(type: ts.Type): boolean {
	const symbolName = type.getSymbol()?.getName();
	return (
		symbolName === "StreamableFile" ||
		symbolName === "Buffer" ||
		symbolName === "Uint8Array"
	);
}

function isDateType(type: ts.Type): boolean {
	return type.getSymbol()?.getName() === "Date";
}

function convertTypeToOpenApiSchema(
	rawType: ts.Type,
	checker: ts.TypeChecker,
	location: ts.Node,
	depth = 0,
	ancestors: Set<ts.Type> = new Set(),
): OpenApiSchema | undefined {
	if (depth > MAX_TYPE_DEPTH) {
		return { type: "object" };
	}

	const type = unwrapPromiseType(rawType, checker);

	if (isVoidType(type) || isUndefinedType(type)) {
		return undefined;
	}

	if (type.flags & ts.TypeFlags.Never) {
		return undefined;
	}

	if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) {
		return {};
	}

	if (isBinaryType(type)) {
		return { type: "string", format: "binary" };
	}

	if (isDateType(type)) {
		return { type: "string", format: "date-time" };
	}

	if (type.isStringLiteral()) {
		return { type: "string", enum: [type.value] };
	}

	if (type.isNumberLiteral()) {
		return { type: "number", enum: [type.value] };
	}

	if (type.flags & ts.TypeFlags.BooleanLiteral) {
		const text = checker.typeToString(type);
		return { type: "boolean", enum: [text === "true"] };
	}

	if (type.flags & ts.TypeFlags.String) {
		return { type: "string" };
	}

	if (type.flags & ts.TypeFlags.Number) {
		return { type: "number" };
	}

	if (type.flags & ts.TypeFlags.BigInt) {
		return { type: "integer", format: "int64" };
	}

	if (type.flags & ts.TypeFlags.Boolean) {
		return { type: "boolean" };
	}

	if (type.isUnion()) {
		let nullable = false;
		const meaningfulTypes: ts.Type[] = [];

		for (const member of type.types) {
			if (isUndefinedType(member)) {
				continue;
			}
			if (isNullType(member)) {
				nullable = true;
				continue;
			}
			meaningfulTypes.push(member);
		}

		if (meaningfulTypes.length === 0) {
			return nullable ? { nullable: true } : undefined;
		}

		// Handle boolean expanded as `true | false`
		if (
			meaningfulTypes.length === 2 &&
			meaningfulTypes.every((t) => Boolean(t.flags & ts.TypeFlags.BooleanLiteral))
		) {
			return nullable ? { type: "boolean", nullable: true } : { type: "boolean" };
		}

		// Handle string literal unions / enums
		if (meaningfulTypes.every((t) => t.isStringLiteral())) {
			const values = meaningfulTypes.map((t) => (t as ts.StringLiteralType).value);
			return {
				type: "string",
				enum: values,
				...(nullable ? { nullable: true } : {}),
			};
		}

		// Handle number literal unions
		if (meaningfulTypes.every((t) => t.isNumberLiteral())) {
			const values = meaningfulTypes.map((t) => (t as ts.NumberLiteralType).value);
			return {
				type: "number",
				enum: values,
				...(nullable ? { nullable: true } : {}),
			};
		}

		if (meaningfulTypes.length === 1 && meaningfulTypes[0]) {
			const inner = convertTypeToOpenApiSchema(
				meaningfulTypes[0],
				checker,
				location,
				depth + 1,
				ancestors,
			);
			if (!inner) return undefined;
			return nullable ? { ...inner, nullable: true } : inner;
		}

		const variants = meaningfulTypes
			.map((member) =>
				convertTypeToOpenApiSchema(
					member,
					checker,
					location,
					depth + 1,
					ancestors,
				),
			)
			.filter((schema): schema is OpenApiSchema => Boolean(schema));

		if (variants.length === 0) return undefined;
		if (variants.length === 1 && variants[0]) {
			return nullable ? { ...variants[0], nullable: true } : variants[0];
		}

		return {
			oneOf: variants,
			...(nullable ? { nullable: true } : {}),
		};
	}

	if (checker.isArrayType(type)) {
		const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
		const itemSchema = typeArgs[0]
			? convertTypeToOpenApiSchema(
					typeArgs[0],
					checker,
					location,
					depth + 1,
					ancestors,
				)
			: {};
		return {
			type: "array",
			items: itemSchema ?? {},
		};
	}

	if (checker.isTupleType(type)) {
		const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
		const itemSchemas = typeArgs
			.map((arg) =>
				convertTypeToOpenApiSchema(arg, checker, location, depth + 1, ancestors),
			)
			.filter((schema): schema is OpenApiSchema => Boolean(schema));
		return {
			type: "array",
			items: itemSchemas.length === 1 && itemSchemas[0] ? itemSchemas[0] : {},
		};
	}

	if (ancestors.has(type)) {
		return { type: "object" };
	}

	const nextAncestors = new Set(ancestors);
	nextAncestors.add(type);

	const symbolProperties = type.getProperties();
	if (symbolProperties.length > 0) {
		const properties: Record<string, OpenApiSchema> = {};
		const required: string[] = [];

		for (const prop of symbolProperties) {
			const propName = prop.getName();
			if (propName.startsWith("__@")) {
				continue;
			}
			const propType = checker.getTypeOfSymbolAtLocation(prop, location);
			if (propType.getCallSignatures().length > 0) {
				continue;
			}

			const hasUndefinedInUnion =
				propType.isUnion() && propType.types.some((t) => isUndefinedType(t));
			const isOptional =
				Boolean(prop.flags & ts.SymbolFlags.Optional) ||
				isUndefinedType(propType) ||
				hasUndefinedInUnion;

			const propSchema = convertTypeToOpenApiSchema(
				propType,
				checker,
				location,
				depth + 1,
				nextAncestors,
			);
			if (!propSchema) {
				continue;
			}

			properties[propName] = propSchema;
			if (!isOptional) {
				required.push(propName);
			}
		}

		return {
			type: "object",
			properties,
			...(required.length > 0 ? { required } : {}),
		};
	}

	const stringIndexType = type.getStringIndexType();
	if (stringIndexType) {
		const valueSchema = convertTypeToOpenApiSchema(
			stringIndexType,
			checker,
			location,
			depth + 1,
			nextAncestors,
		);
		return {
			type: "object",
			additionalProperties: valueSchema ?? true,
		};
	}

	return { type: "object" };
}

function hasControllerDecorator(node: ts.ClassDeclaration): boolean {
	const decorators = ts.canHaveDecorators(node)
		? ts.getDecorators(node)
		: undefined;
	if (!decorators) return false;

	return decorators.some((decorator) => {
		if (!ts.isCallExpression(decorator.expression)) return false;
		const expr = decorator.expression.expression;
		return ts.isIdentifier(expr) && expr.text === "Controller";
	});
}

function collectControllerResponseSchemas(
	tsconfigPath: string,
): Map<string, { schema: OpenApiSchema; isBinary: boolean }> {
	const result = new Map<string, { schema: OpenApiSchema; isBinary: boolean }>();
	const resolvedConfigPath = resolve(tsconfigPath);
	const configFile = ts.readConfigFile(resolvedConfigPath, ts.sys.readFile);
	if (configFile.error) {
		return result;
	}

	const parsed = ts.parseJsonConfigFileContent(
		configFile.config,
		ts.sys,
		resolve(resolvedConfigPath, ".."),
	);
	const program = ts.createProgram({
		rootNames: parsed.fileNames,
		options: parsed.options,
	});
	const checker = program.getTypeChecker();

	for (const sourceFile of program.getSourceFiles()) {
		if (
			sourceFile.isDeclarationFile ||
			sourceFile.fileName.includes("/node_modules/") ||
			!sourceFile.fileName.endsWith(".controller.ts")
		) {
			continue;
		}

		ts.forEachChild(sourceFile, (node) => {
			if (!ts.isClassDeclaration(node) || !node.name) return;
			if (!hasControllerDecorator(node)) return;

			const controllerName = node.name.text;
			for (const member of node.members) {
				if (!ts.isMethodDeclaration(member) || !ts.isIdentifier(member.name)) {
					continue;
				}
				const methodName = member.name.text;
				const signature = checker.getSignatureFromDeclaration(member);
				if (!signature) continue;

				const returnType = unwrapPromiseType(
					checker.getReturnTypeOfSignature(signature),
					checker,
				);
				const binary = isBinaryType(returnType);
				const schema = convertTypeToOpenApiSchema(
					returnType,
					checker,
					member,
				);
				if (!schema) continue;

				result.set(`${controllerName}_${methodName}`, {
					schema,
					isBinary: binary,
				});
			}
		});
	}

	return result;
}

const HTTP_METHODS = [
	"get",
	"post",
	"put",
	"patch",
	"delete",
	"options",
	"head",
] as const;

export function enrichOpenApiDocumentWithResponses(
	document: OpenAPIObject,
	tsconfigPath = resolve(import.meta.dirname, "../../../tsconfig.json"),
): OpenAPIObject {
	const responseSchemas = collectControllerResponseSchemas(tsconfigPath);

	for (const pathItem of Object.values(document.paths ?? {})) {
		if (!pathItem) continue;

		for (const method of HTTP_METHODS) {
			const operation = pathItem[method];
			if (!operation?.operationId || !operation.responses) continue;

			const inferred = responseSchemas.get(operation.operationId);
			if (!inferred) continue;

			const successStatus = Object.keys(operation.responses).find((status) =>
				status.startsWith("2"),
			);
			if (!successStatus) continue;

			const responseObj = operation.responses[successStatus];
			if (!responseObj || "$ref" in responseObj || responseObj.content) {
				continue;
			}

			const contentType = inferred.isBinary
				? "application/octet-stream"
				: "application/json";

			responseObj.content = {
				[contentType]: {
					schema: inferred.schema,
				},
			};
		}
	}

	return document;
}
