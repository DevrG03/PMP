"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCompanies, useRounds } from "@/hooks/useTrackSheet";
import { CompanySlideOver } from "@/components/companies/CompanySlideOver";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { Search, MapPin, DollarSign } from "lucide-react";

import type { Company } from "@/types";

const COMPANY_CATEGORIES = ["CAT_I", "CAT_II"] as const;
const OFFER_TYPES = ["J", "WI_PLUS_J", "WI", "SI"] as const;

type CreateCompanyFormState = {
  name: string;
  sector: string;
  offer_type: (typeof OFFER_TYPES)[number];
  ctc_min_lpa: string;
  ctc_max_lpa: string;
  minimum_cgpa: string;
  eligible_branches: string;
  assigned_crs: string;
  website: string;
};

const DEFAULT_CREATE_COMPANY_FORM: CreateCompanyFormState = {
  name: "",
  sector: "",
  offer_type: "J",
  ctc_min_lpa: "",
  ctc_max_lpa: "",
  minimum_cgpa: "0",
  eligible_branches: "",
  assigned_crs: "",
  website: ""
};

function parseCsvField(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function CompaniesPage() {
  const { season } = useActiveSeason();
  const { data: companies = [], isLoading } = useCompanies(season.id);
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [createForm, setCreateForm] = useState<CreateCompanyFormState>(DEFAULT_CREATE_COMPANY_FORM);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  const { data: rounds = [], isLoading: roundsLoading } = useRounds(selectedCompany?.company_id ?? "");

  const filteredCompanies = useMemo(() => {
    return companies.filter((company) => {
      const matchesSearch =
        !searchQuery ||
        company.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        company.sector.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = !categoryFilter || company.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [companies, searchQuery, categoryFilter]);

  const updateCreateForm = (field: keyof CreateCompanyFormState, value: string) => {
    setCreateForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);

    const trimmedName = createForm.name.trim();
    const trimmedSector = createForm.sector.trim();
    const ctcMin = Number(createForm.ctc_min_lpa);
    const ctcMax = createForm.ctc_max_lpa.trim() ? Number(createForm.ctc_max_lpa) : undefined;
    const minimumCgpa = Number(createForm.minimum_cgpa);

    if (!trimmedName || !trimmedSector || Number.isNaN(ctcMin) || Number.isNaN(minimumCgpa)) {
      setCreateError("Please fill all required fields with valid values.");
      return;
    }

    if (minimumCgpa < 0 || minimumCgpa > 10) {
      setCreateError("Minimum CGPA must be between 0 and 10.");
      return;
    }

    if (ctcMax !== undefined && Number.isNaN(ctcMax)) {
      setCreateError("Please enter a valid maximum CTC value.");
      return;
    }

    setIsSubmittingCreate(true);

    try {
      const payload = {
        season_id: season.id,
        name: trimmedName,
        sector: trimmedSector,
        offer_type: createForm.offer_type,
        ctc_min_lpa: ctcMin,
        ctc_max_lpa: ctcMax,
        minimum_cgpa: minimumCgpa,
        eligible_branches: parseCsvField(createForm.eligible_branches),
        assigned_crs: parseCsvField(createForm.assigned_crs),
        website: createForm.website.trim() || undefined
      };

      const response = await fetch("/api/companies", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(errorBody?.error?.message || "Unable to create company");
      }

      setCreateSuccess("Company created successfully.");
      setShowCreatePanel(false);
      setCreateForm(DEFAULT_CREATE_COMPANY_FORM);
      await queryClient.invalidateQueries({ queryKey: ["companies", season.id] });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to create company";
      setCreateError(message);
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Companies</h1>
          <p className="mt-1 text-slate-600">Browse and manage participating companies</p>
        </div>
        <button
          type="button"
          data-testid="companies-add-btn"
          onClick={() => {
            setShowCreatePanel((prev) => !prev);
            setCreateError(null);
            setCreateSuccess(null);
          }}
          className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2"
        >
          Add Company
        </button>
      </div>

      {createSuccess ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{createSuccess}</div>
      ) : null}

      {createError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{createError}</div>
      ) : null}

      {showCreatePanel ? (
        <form
          data-testid="companies-create-form"
          onSubmit={handleCreateSubmit}
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Name *</span>
              <input
                type="text"
                required
                value={createForm.name}
                onChange={(e) => updateCreateForm("name", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Sector *</span>
              <input
                type="text"
                required
                value={createForm.sector}
                onChange={(e) => updateCreateForm("sector", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Offer Type</span>
              <select
                value={createForm.offer_type}
                onChange={(e) => updateCreateForm("offer_type", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              >
                {OFFER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Minimum CGPA * (0-10)</span>
              <input
                type="number"
                min={0}
                max={10}
                step="0.01"
                required
                value={createForm.minimum_cgpa}
                onChange={(e) => updateCreateForm("minimum_cgpa", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">CTC Min (LPA) *</span>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={createForm.ctc_min_lpa}
                onChange={(e) => updateCreateForm("ctc_min_lpa", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">CTC Max (LPA)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={createForm.ctc_max_lpa}
                onChange={(e) => updateCreateForm("ctc_max_lpa", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Eligible Branches (comma-separated)</span>
              <input
                type="text"
                value={createForm.eligible_branches}
                onChange={(e) => updateCreateForm("eligible_branches", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Assigned CR UIDs (comma-separated)</span>
              <input
                type="text"
                value={createForm.assigned_crs}
                onChange={(e) => updateCreateForm("assigned_crs", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Website</span>
              <input
                type="url"
                value={createForm.website}
                onChange={(e) => updateCreateForm("website", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="companies-create-submit"
              disabled={isSubmittingCreate}
              className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmittingCreate ? "Creating..." : "Create Company"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search companies..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2 text-sm placeholder-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
        >
          <option value="">All categories</option>
          {COMPANY_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Companies Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-48 bg-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredCompanies.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="text-slate-600">No companies found</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCompanies.map((company) => (
            <button
              key={company.company_id}
              onClick={() => setSelectedCompany(company)}
              className="rounded-lg border border-slate-200 bg-white p-5 text-left hover:border-brand hover:shadow-lg transition-all"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-slate-900 flex-1">{company.name}</h3>
                <span
                  className={`flex-shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    company.status === "ACTIVE"
                      ? "bg-green-100 text-green-800"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {company.status}
                </span>
              </div>

              <p className="text-sm text-slate-600">{company.sector}</p>

              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <DollarSign className="h-4 w-4" />
                  <span>CTC: ₹{company.effective_ctc_lpa} LPA</span>
                </div>

                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <MapPin className="h-4 w-4" />
                  <span>{company.category}</span>
                </div>
              </div>

              <p className="mt-3 text-xs text-brand font-medium">View Details →</p>
            </button>
          ))}
        </div>
      )}

      <CompanySlideOver
        isOpen={!!selectedCompany}
        company={selectedCompany}
        rounds={rounds}
        roundsLoading={roundsLoading}
        onClose={() => setSelectedCompany(null)}
      />
    </div>
  );
}
