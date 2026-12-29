export function missingPage(template: string) {
  return template
    .replace(/<title>[^<]*<\/title>/, '<title>Page not found · Civictwine</title>')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<script type="module"[^>]*><\/script>/g, '')
    .replace(
      '<div id="root"></div>',
      `
      <main class="lost">
        <span class="brand"><img src="/mark.svg" alt="">Civictwine</span>
        <div class="lost-scene">
          <img src="/maplewood.webp" alt="">
          <span>404</span>
        </div>
        <h1>Page not found</h1>
        <p>This link may be broken, or the page may have moved.</p>
        <a class="primary" href="/">Back to home</a>
      </main>`,
    )
}
