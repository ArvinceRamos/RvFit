import { Alert, Card, Stack, Txt } from "~/components/ui";

// One block of Today or Progress that could not be read (web: src/components/failed-block.tsx). It says so in its own
// place, so the rest of the screen still works, and a failed read never looks like "none saved" or 0.
export function FailedBlock({ title, what }: { title: string; what: string }) {
  return (
    <Card>
      <Stack gap={12}>
        <Txt variant="section">{title}</Txt>
        <FailedText what={what} />
      </Stack>
    </Card>
  );
}

/** what: the subject of the sentence, for example "Your steps". */
export function FailedText({ what }: { what: string }) {
  return <Alert tone="danger">{`${what} could not be loaded. Pull down to try again.`}</Alert>;
}
