import { Demo } from "@/components/demo";
export const metadata = { title: "Try as doctor" };
export default function P() { return <Demo as="doctor" href="/app/requests" name="Dr. Priya Raman" lead="Spine doctor at Bayou Spine & Joint. Your session has started." can={["Support expedited review with a doctor's statement", "Add clinical facts in a signed addendum", "Sign appeals and handle emergency alerts"]} steps={["Open Grace Liu's draft.", "Click Support expedited and see the risk fall from 90 to 10.", "Switch to Maria at the top to send it."]} />; }
