import { Check, Clock, Truck, Package, Heart } from "lucide-react";

const STEPS = [
  { key: "posted", label: "Posted", icon: Package },
  { key: "accepted", label: "Accepted", icon: Check },
  { key: "collected", label: "Collected", icon: Truck },
  { key: "delivered", label: "Delivered", icon: Heart },
];

export default function StatusTimeline({ currentStatus, timeline = [] }) {
  const currentIdx = STEPS.findIndex(s => s.key === currentStatus);

  const getTimestamp = (key) => {
    const entry = timeline.find(t => t.status === key);
    if (!entry) return null;
    try {
      return new Date(entry.timestamp).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" });
    } catch { return null; }
  };

  return (
    <div className="flex flex-col gap-0" data-testid="status-timeline">
      {STEPS.map((step, idx) => {
        const isActive = idx <= currentIdx;
        const isCurrentStep = idx === currentIdx;
        const Icon = step.icon;
        const ts = getTimestamp(step.key);
        return (
          <div key={step.key} className="flex items-start gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all duration-300
                  ${isCurrentStep ? "bg-[#2C5E43] border-[#2C5E43] text-white shadow-md shadow-[#2C5E43]/20" :
                    isActive ? "bg-[#2C5E43] border-[#2C5E43] text-white" :
                    "bg-white border-stone-200 text-stone-300"}`}
                data-testid={`timeline-step-${step.key}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              {idx < STEPS.length - 1 && (
                <div className={`w-0.5 h-10 transition-colors duration-300 ${isActive && idx < currentIdx ? "bg-[#2C5E43]" : "bg-stone-200"}`} />
              )}
            </div>
            <div className="pt-1.5 pb-4">
              <p className={`text-sm font-semibold ${isActive ? "text-[#2A312B]" : "text-stone-400"}`}>{step.label}</p>
              {ts && <p className="text-xs text-[#5C665F] mt-0.5">{ts}</p>}
              {isCurrentStep && (
                <span className="inline-flex items-center gap-1 mt-1 text-xs text-[#2C5E43] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C5E43] animate-pulse-dot" /> Current
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
