import { Activity, ClipboardList, Dumbbell, LayoutDashboard, Settings, Sparkles, Target, UtensilsCrossed, Watch, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords: string };

export const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, keywords: "home today overview" },
  { href: "/food", label: "Food Log", icon: UtensilsCrossed, keywords: "nutrition meals kilojoules kj energy calories macros eat" },
  { href: "/strategy", label: "Strategy", icon: Target, keywords: "goal targets check-in expenditure tdee" },
  { href: "/progress", label: "Progress", icon: Activity, keywords: "analytics charts weight prs photos measurements" },
  { href: "/workouts", label: "Workouts", icon: Dumbbell, keywords: "training sessions gym history log" },
  { href: "/programs", label: "Programs", icon: ClipboardList, keywords: "plan split routine generate" },
  { href: "/coach", label: "Coach", icon: Sparkles, keywords: "claude ai plan planner review replan missed week" },
  { href: "/devices", label: "Devices", icon: Watch, keywords: "wearables hume luna import sync sleep hrv" },
  { href: "/settings", label: "Settings", icon: Settings, keywords: "profile export import gym plates" },
];
