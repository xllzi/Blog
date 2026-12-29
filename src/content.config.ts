import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
	loader: glob({ base: './src/content/posts', pattern: '**/*.{md,json}' }),
	schema: z.object({
		title: z.string().trim().min(1),
		date: z.union([z.iso.date(), z.date().transform((date) => date.toISOString().slice(0, 10))]),
		category: z.string().trim().min(1),
	}).and(z.union([
		// Older notebooks have an HTML body but no explicit kind.
		z.object({ kind: z.literal('notebook').default('notebook'), html: z.string().min(1) }),
		z.object({
			kind: z.literal('article').default('article'),
			html: z.never().optional(),
			generator: z.never().optional(),
		}),
	])),
});

export const collections = { posts };
