import { Instrument_Serif } from "next/font/google";

// The serif accent: one word on the landing page and one on the finish screen. Declared once, so both use one file,
// and only those pages load it. Next hosts the file with the app, so there is no third-party request at runtime.
export const serif = Instrument_Serif({ weight: "400", style: "italic", subsets: ["latin"] });
