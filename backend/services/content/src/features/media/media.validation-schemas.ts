import { z } from "zod";

export const FileNameParamsSchema = z.object({
	fileName: z.string().min(1),
});

export type FileNameParams = z.infer<typeof FileNameParamsSchema>;
