import React from "react";
import { Text, type TextStyle } from "react-native";
import { colors } from "../ui";

// Model text comes back as light Markdown: **bold**, "- " bullets and "#" headings.
// Render those instead of showing the raw asterisks.
const bold: TextStyle = { fontFamily: "Allo-Bold", color: colors.text };

function inline(line: string, key: string) {
  return line.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).map((part, i) =>
    /^(\*\*|__).+(\*\*|__)$/.test(part) ? (
      <Text key={`${key}-${i}`} style={bold}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part.replace(/`/g, "")
    ),
  );
}

export function Rich({ text, style }: { text: string; style?: TextStyle | TextStyle[] }) {
  const lines = text.trim().split("\n");
  return (
    <Text selectable style={style}>
      {lines.map((raw, i) => {
        const heading = /^#+\s*/.test(raw);
        const line = raw.replace(/^#+\s*/, "").replace(/^\s*[-*]\s+/, "• ");
        return (
          <React.Fragment key={i}>
            {heading ? <Text style={bold}>{line.replace(/\*\*/g, "")}</Text> : inline(line, String(i))}
            {i < lines.length - 1 ? "\n" : ""}
          </React.Fragment>
        );
      })}
    </Text>
  );
}
