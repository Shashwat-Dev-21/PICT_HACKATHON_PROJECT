import { ArrowRight, Lock, Network, ShieldCheck, Stethoscope } from "lucide-react";
import { Link } from "react-router-dom";
import { BrandLogo } from "../../components/common/BrandLogo";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";

const CAPABILITIES = [
  {
    icon: Network,
    title: "Collaborative Federated Learning",
    description:
      "Train shared clinical models across 15 simulated institutions without pooling raw patient records centrally.",
  },
  {
    icon: Lock,
    title: "Differential Privacy & Group Masking",
    description:
      "Protect patient-level contributions with DP-SGD and pairwise-canceling group updates before server aggregation.",
  },
  {
    icon: ShieldCheck,
    title: "Zero-Trust Verification & Trust Scoring",
    description:
      "Verify institutional identity, detect anomalous group aggregates via coordinate-wise median, and enforce RBAC.",
  },
  {
    icon: Stethoscope,
    title: "Clinical Decision Support",
    description:
      "Assist care teams with 30-day diabetic readmission risk indicators and key contributing clinical factors.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#172b4d]">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo />
          <div className="flex items-center gap-3">
            <Link to="/request-access">
              <Button variant="secondary">Request Access</Button>
            </Link>
            <Link to="/login">
              <Button variant="primary">Sign In</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="bg-gradient-to-br from-[#0a172b] via-[#10233f] to-[#17335a] py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Badge variant="cyan" className="mb-4 bg-sky-400/15 text-sky-300 border-sky-400/30">
            HC-07 • Privacy-Preserving Federated Healthcare Intelligence Network
          </Badge>
          <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight sm:text-5xl">
            Collaborative Clinical AI.
            <span className="block text-[#38bdf8]">
              Confidential Patient Records.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300">
            MEDNEXUS AI enables multiple healthcare institutions to jointly train
            30-day diabetic readmission risk models while raw patient records
            remain inside each hospital boundary.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/login">
              <Button variant="primary" size="lg">
                Sign In to Workspace
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/request-access">
              <Button
                variant="secondary"
                size="lg"
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                Request Institutional Access
              </Button>
            </Link>
          </div>
          <p className="mt-6 text-xs text-slate-400">
            Research & hackathon prototype • Uses simulated hospital partitions •
            Supports qualified clinicians without replacing clinical judgement
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-2xl font-extrabold text-[#172b4d]">
            Platform Capabilities
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Built on a modular zero-trust foundation supporting Role-Based Access
            Control, PostgreSQL audit persistence, and six parallel FL/ML modules.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#0d9488]/10 text-[#0d9488]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-[#172b4d]">
                  {cap.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {cap.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
