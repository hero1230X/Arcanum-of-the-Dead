const PREFIX = "[Arcanum of the Dead]";

function formatDetails(details) {
  if (details === undefined) return "";
  try {
    return \` \${JSON.stringify(details)}\`;
  } catch {
    return " [details unavailable]";
  }
}

export const logger = Object.freeze({
  info(message, details) {
    console.warn(\`\${PREFIX} \${message}\${formatDetails(details)}\`);
  },
  error(message, details) {
    console.error(\`\${PREFIX} \${message}\${formatDetails(details)}\`);
  },
});
