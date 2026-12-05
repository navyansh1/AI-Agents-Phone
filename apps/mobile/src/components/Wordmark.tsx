import { Text } from "react-native";
import { colors } from "../ui";
export function Wordmark() {
  return (
    <Text
      accessibilityLabel="Linekeeper"
      style={{
        color: colors.text,
        fontFamily: "Allo-Bold",
        fontSize: 29,
        letterSpacing: -1.4,
        lineHeight: 36,
      }}
    >
      Linekeeper
    </Text>
  );
}
