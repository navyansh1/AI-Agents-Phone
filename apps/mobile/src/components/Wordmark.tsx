import { Text } from "react-native";
import { colors } from "../ui";
export function Wordmark() {
  return (
    <Text
      accessibilityLabel="DialSonic"
      numberOfLines={1}
      style={{
        color: colors.text,
        fontFamily: "Allo-Bold",
        fontSize: 29,
        letterSpacing: -1.4,
        lineHeight: 36,
      }}
    >
      DialSonic
    </Text>
  );
}
