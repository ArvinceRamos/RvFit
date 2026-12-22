import { useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import type { ScrollView } from "react-native";
import { GLOSSARY } from "@/lib/glossary";
import { Screen } from "~/components/screen";
import { Card, Stack, Txt } from "~/components/ui";

// What the words in RvFit mean (web: /glossary), from the same shared list. ?term=Macros scrolls to that entry.
export default function Glossary() {
  const { term: wanted } = useLocalSearchParams<{ term?: string }>();
  const scrollRef = useRef<ScrollView>(null);
  // The entry's place is inside its card, so both are needed. Layout events come in either order.
  const place = useRef<{ card?: number; entry?: number }>({});

  function placed(part: "card" | "entry", y: number) {
    place.current[part] = y;
    const { card, entry } = place.current;
    if (card !== undefined && entry !== undefined) scrollRef.current?.scrollTo({ y: card + entry, animated: false });
  }

  return (
    <Screen scrollRef={scrollRef}>
      <Txt tone="muted">What the words in RvFit mean.</Txt>
      {GLOSSARY.map(({ group, terms }) => (
        <Card key={group} onLayout={terms.some(({ term }) => term === wanted) ? (event) => placed("card", event.nativeEvent.layout.y) : undefined}>
          <Stack gap={16}>
            <Txt variant="section">{group}</Txt>
            {terms.map(({ term, meaning }) => (
              <Stack gap={4} key={term} onLayout={term === wanted ? (event) => placed("entry", event.nativeEvent.layout.y) : undefined}>
                <Txt weight="semibold">{term}</Txt>
                <Txt style={{ lineHeight: 24 }} tone="muted">{meaning}</Txt>
              </Stack>
            ))}
          </Stack>
        </Card>
      ))}
    </Screen>
  );
}
