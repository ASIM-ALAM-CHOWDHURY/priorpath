import { Demo } from "@/components/demo";
export const metadata = { title: "Try as coordinator" };
export default function P() { return <Demo as="coordinator" href="/app" name="Maria Delgado" lead="Prior authorization coordinator at Bayou Spine & Joint. Your session has started." can={["Read orders, faxes, letters and patient messages", "Approve and send requests, replies and signed appeals", "Record payer decisions and save payer memory"]} steps={["Open the Inbox and read Walter's order.", "Approve and submit it, then look at Today.", "Open Deadlines and move the clock 24 hours."]} />; }
