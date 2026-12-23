import {
  Activity, BarChart3, BookOpen, Building2, ClipboardCheck, Cpu, Database, Factory, FileText, FlaskConical, Fuel, GitBranch, GraduationCap, HardHat,
  History, Landmark, Layers, LayoutDashboard, Leaf, LifeBuoy, Lock, Map, MessagesSquare, Mountain, Network, Pill, Rocket, Scale, Share2, ShieldAlert,
  ShieldCheck, Ship, Siren, Sparkles, Sprout, TrendingUp, Waypoints, Wind, Circle, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity, BarChart3, BookOpen, Building2, ClipboardCheck, Cpu, Database, Factory, FileText, FlaskConical, Fuel, GitBranch, GraduationCap, HardHat,
  History, Landmark, Layers, LayoutDashboard, Leaf, LifeBuoy, Lock, Map, MessagesSquare, Mountain, Network, Pill, Rocket, Scale, Share2, ShieldAlert,
  ShieldCheck, Ship, Siren, Sparkles, Sprout, TrendingUp, Waypoints, Wind,
};

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const C = ICONS[name] ?? Circle;
  return <C size={size} className={className} aria-hidden />;
}
