// One block of Today or Progress that could not be read. It says so in its own place, so the rest of the page
// still works, and a failed read never looks like "none saved" or 0.
export function FailedBlock({ title, what, as: Heading = "h3", className = "" }: { title: string; what: string; as?: "h2" | "h3"; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <Heading className="section-title">{title}</Heading>
      <FailedText what={what} />
    </section>
  );
}

// what: the subject of the sentence, for example "Your steps" or "This week's workouts".
export function FailedText({ what }: { what: string }) {
  return <p className="alert-danger mt-3" role="alert">{what} could not be loaded. Reload the page to try again.</p>;
}
