/* Handles Android Web Share Target POST requests for Pic2PDF */
const SHARE_CACHE_NAME = 'pic2pdf-share-temp';

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const files = formData.getAll('images');
          const cache = await caches.open(SHARE_CACHE_NAME);

          // Clear any leftover temp entries first
          const existingKeys = await cache.keys();
          await Promise.all(existingKeys.map((req) => cache.delete(req)));

          let index = 0;
          for (const entry of files) {
            if (entry && typeof entry.arrayBuffer === 'function') {
              const fileName = entry.name || `shared-image-${index + 1}.jpg`;
              const headers = new Headers({
                'Content-Type': entry.type || 'application/octet-stream',
                'X-Share-Filename': encodeURIComponent(fileName),
              });
              await cache.put(
                `/__shared_file__/${index}`,
                new Response(entry, { headers })
              );
              index += 1;
            }
          }

          return Response.redirect('/?shared=1', 303);
        } catch {
          return Response.redirect('/?shared=error', 303);
        }
      })()
    );
  }
});
