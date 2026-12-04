import { HealthStatus } from '../components/HealthStatus.jsx';

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Report Civic Issues',
    description:
      'Citizens submit photos, street addresses, and optional GPS coordinates with a unique tracking ID.',
  },
  {
    step: '02',
    title: 'Community Verification',
    description:
      'Neighbors independently confirm observation and support escalation until review thresholds are met.',
  },
  {
    step: '03',
    title: 'Admin Review & Escalation',
    description:
      'Admins verify evidence, assign responsible authorities, and log official references and X post links.',
  },
  {
    step: '04',
    title: 'Resolution Verification',
    description:
      'Citizens confirm whether fixes hold on the ground or flag unresolved issues before final closure.',
  },
];

export function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
          Civic Issue Reporting &amp; Verification
        </span>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Accountable local infrastructure, verified by your community.
        </h1>

        <p className="mt-3 max-w-2xl text-base text-slate-600">
          Civix tracks neighborhood issues—water, electricity, roads, garbage,
          drainage, and streetlights—from initial citizen report through
          community confirmation, official escalation, and on-the-ground
          resolution verification.
        </p>

        <div className="mt-8">
          <HealthStatus />
        </div>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {WORKFLOW_STAGES.map((stage) => (
          <article
            key={stage.step}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <span className="text-xs font-bold tracking-wider text-emerald-700">
              STAGE {stage.step}
            </span>
            <h2 className="mt-2 text-base font-semibold text-slate-900">
              {stage.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {stage.description}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}

