"use client";

import { X, DollarSign, Users, Globe, MapPin } from "lucide-react";

import { RoundCard } from "@/components/companies/RoundCard";
import type { Company, Round } from "@/types";

type CompanySlideOverProps = {
  isOpen: boolean;
  company: Company | null;
  rounds: Round[];
  roundsLoading: boolean;
  onClose: () => void;
};

export function CompanySlideOver({
  isOpen,
  company,
  rounds,
  roundsLoading,
  onClose
}: CompanySlideOverProps) {
  if (!isOpen || !company) return null;

  return (
    <div className="fixed inset-0 z-40 overflow-hidden">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
        <div className="pointer-events-auto w-screen max-w-md overflow-y-auto bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 p-6">
            <h2 className="text-lg font-semibold text-slate-900">{company.name}</h2>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {/* Company Details */}
            <div className="space-y-4 p-6">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Sector</p>
                <p className="mt-1 text-sm text-slate-900">{company.sector}</p>
              </div>

              {company.website && (
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
                    <Globe className="h-3 w-3" /> Website
                  </p>
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 text-sm text-brand hover:underline break-all"
                  >
                    {company.website}
                  </a>
                </div>
              )}

              <div className="grid gap-2">
                <p className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
                  <DollarSign className="h-3 w-3" /> CTC Range
                </p>
                <div className="text-sm text-slate-900">
                  ₹{company.ctc_min_lpa}
                  {company.ctc_max_lpa ? ` - ₹${company.ctc_max_lpa}` : ""} LPA
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Effective CTC</p>
                <p className="mt-1 text-sm font-semibold text-brand">₹{company.effective_ctc_lpa} LPA</p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Offer Type</p>
                <p className="mt-1 text-sm text-slate-900">{company.offer_type}</p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Category</p>
                <p className="mt-1 text-sm text-slate-900">{company.category}</p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Status</p>
                <span
                  className={`mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    company.status === "ACTIVE"
                      ? "bg-green-100 text-green-800"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {company.status}
                </span>
              </div>

              {company.eligible_branches && company.eligible_branches.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Eligible Branches</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {company.eligible_branches.join(", ")}
                  </p>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Minimum CGPA</p>
                <p className="mt-1 text-sm text-slate-900">{company.minimum_cgpa}</p>
              </div>
            </div>

            {/* Rounds */}
            <div className="p-6">
              <h3 className="mb-4 font-semibold text-slate-900">Rounds</h3>

              {roundsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-24 rounded-lg bg-slate-200 animate-pulse" />
                  ))}
                </div>
              ) : rounds.length === 0 ? (
                <p className="text-sm text-slate-500">No rounds scheduled</p>
              ) : (
                <div className="space-y-3">
                  {rounds.map((round) => (
                    <RoundCard key={round.round_id} round={round} company={company} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
