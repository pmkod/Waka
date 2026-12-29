import type { InputSchema, LocalHook, SingletonBase } from "elysia";

type RouteSpecs = LocalHook<
	{ [K in keyof InputSchema]: InputSchema[K] },
	any,
	SingletonBase,
	{}
>;

export type { RouteSpecs };
