import { createFileRoute } from '@tanstack/react-router';

import { r2FromSettings } from '@/core/storage/r2';
import { getAllConfigs } from '@/modules/config/service';

export const Route = createFileRoute('/api/storage/image/$signature/$file')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const r2 = r2FromSettings(await getAllConfigs());
        const image = await r2?.readSignedImage(params.file, params.signature);
        if (!image) return new Response(null, { status: 404 });
        return new Response(image.body, {
          headers: {
            'Content-Type': image.contentType,
            'Cache-Control': 'private, max-age=300',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Referrer-Policy': 'no-referrer',
          },
        });
      },
    },
  },
});
