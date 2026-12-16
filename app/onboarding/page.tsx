import type { Metadata } from "next";
import { Onboarding } from "@/components/Onboarding";

export const metadata: Metadata = {
  title: "بسطة | هوية المتجر",
  description: "Set up your store identity and take your first steps toward launching.",
};

export default function OnboardingPage() {
  return <Onboarding />;
}
