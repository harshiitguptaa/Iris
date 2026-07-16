window.renderMarkdown = function (raw) {
  return marked.parse(raw, {
    gfm: true,      // enables GitHub-style tables, strikethrough, etc.
    breaks: true    // treats single line breaks as <br>
  });
};
