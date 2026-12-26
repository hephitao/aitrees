import type { APIRoute, GetStaticPaths } from 'astro';
import { labs, labsByUse } from '../../lib/labs.ts';
import { gardenPreview, labPreview } from '../../lib/preview.ts';

export const getStaticPaths: GetStaticPaths = () => ['garden', ...labs.map((lab) => lab.slug)].map((name) => ({ params: { name } }));

export const GET: APIRoute = async ({ params }) => {
  const lab = labs.find(({ slug }) => slug === params.name);
  const image = await (lab ? labPreview(lab) : gardenPreview(labsByUse));
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
};
