function panel(title, lines = [], footer = "© Mr Marco") {
  return [
    `╭─〔 ${title} 〕`,
    ...lines.map((line) => `│ ${line}`),
    "╰────────────────────",
    footer
  ].join("\n");
}

function error(message) {
  return panel("ERREUR", [`× ${message}`]);
}

function info(message) {
  return panel("INFORMATION", [`· ${message}`]);
}

function progress(message) {
  return panel("TRAITEMENT", [`… ${message}`]);
}

function success(message) {
  return panel("TERMINÉ", [`✓ ${message}`]);
}

module.exports = { panel, error, info, progress, success };
