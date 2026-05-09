"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCompanies } from "@/hooks/useTrackSheet";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { COMPANY_STATUSES } from "@/types/enums";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, MapPin, DollarSign, Pencil, CalendarDays } from "lucide-react";

import type { Company, Round } from "@/types";
import type { User } from "@/types/auth";

const COMPANY_CATEGORIES = ["CAT_I", "CAT_II"] as const;
const OFFER_TYPES = ["J", "WI_PLUS_J", "WI", "SI"] as const;

type SettingsUsersResponse = {
  success: boolean;
  data: User[];
};

type RoundsResponse = {
  success: boolean;
  data: Round[];
};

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

type EditCompanyFormState = CreateCompanyFormState;

const DEFAULT_CREATE_COMPANY_FORM: CreateCompanyFormState & { status: (typeof COMPANY_STATUSES)[number] } = {
  name: "",
  sector: "",
  offer_type: "J",
  ctc_min_lpa: "",
  ctc_max_lpa: "",
  minimum_cgpa: "0",
  eligible_branches: "",
  assigned_crs: "",
  website: ""
  ,
  status: "ACTIVE"
};

function parseCsvField(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatUpcomingRoundDate(scheduledAt?: string | Date) {
  if (!scheduledAt) {
    return "Date TBD";
  }

  const date = scheduledAt instanceof Date ? scheduledAt : new Date(scheduledAt);

  if (Number.isNaN(date.getTime())) {
    return "Date TBD";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

function getNearestUpcomingRound(rounds: Round[]) {
  return rounds
    .filter((round) => round.status === "UPCOMING")
    .sort((left, right) => {
      const leftTime = left.scheduled_at ? new Date(left.scheduled_at).getTime() : Number.POSITIVE_INFINITY;
      const rightTime = right.scheduled_at ? new Date(right.scheduled_at).getTime() : Number.POSITIVE_INFINITY;

      if (leftTime !== rightTime) {
        return leftTime - rightTime;
      }

      return left.round_number - right.round_number;
    })[0];
}

function toCompanyFormState(company: Company): EditCompanyFormState & { status: (typeof COMPANY_STATUSES)[number] } {
  return {
    name: company.name,
    sector: company.sector,
    offer_type: company.offer_type,
    ctc_min_lpa: String(company.ctc_min_lpa),
    ctc_max_lpa: company.ctc_max_lpa !== undefined ? String(company.ctc_max_lpa) : "",
    minimum_cgpa: String(company.minimum_cgpa),
    eligible_branches: company.eligible_branches.join(", "),
    assigned_crs: company.assigned_crs.join(", "),
    website: company.website ?? ""
    ,
    status: company.status
  };
}

export default function CompaniesPage() {
  const { season } = useActiveSeason();
  const { data: companies = [], isLoading } = useCompanies(season.id);
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useCurrentUser();
  const canManageCompanies = ["CONVENER", "DEPUTY_CONVENER", "COMPANY_MANAGER"].includes(user?.role ?? "");
  const [usersList, setUsersList] = useState<User[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [upcomingRoundsByCompanyId, setUpcomingRoundsByCompanyId] = useState<Record<string, Round | null>>({});

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [createForm, setCreateForm] = useState<CreateCompanyFormState>(DEFAULT_CREATE_COMPANY_FORM);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [editForm, setEditForm] = useState<EditCompanyFormState>(DEFAULT_CREATE_COMPANY_FORM);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  useEffect(() => {
    let isActive = true;

    const fetchUsers = async () => {
      try {
        const response = await fetch("/api/settings/users", {
          credentials: "include"
        });

        const payload = (await response.json()) as SettingsUsersResponse;

        if (!response.ok || !payload.success) {
          throw new Error("Failed to load user names");
        }

        if (isActive) {
          setUsersList(payload.data ?? []);
          setUsersError(null);
        }
      } catch {
        if (isActive) {
          setUsersError("User names unavailable");
        }
      }
    };

    fetchUsers();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    let isActive = true;

    const fetchUpcomingRounds = async () => {
      if (companies.length === 0) {
        setUpcomingRoundsByCompanyId({});
        return;
      }

      const results = await Promise.all(
        companies.map(async (company) => {
          try {
            const response = await fetch(`/api/rounds?company_id=${company.company_id}`, {
              credentials: "include"
            });

            const payload = (await response.json()) as RoundsResponse;

            if (!response.ok || !payload.success) {
              return [company.company_id, null] as const;
            }

            return [company.company_id, getNearestUpcomingRound(payload.data ?? []) ?? null] as const;
          } catch {
            return [company.company_id, null] as const;
          }
        })
      );

      if (isActive) {
        setUpcomingRoundsByCompanyId(Object.fromEntries(results));
      }
    };

    fetchUpcomingRounds();

    return () => {
      isActive = false;
    };
  }, [companies]);

  const getUserDisplayName = (uid: string) => {
    const matchedUser = usersList.find((entry) => entry.uid === uid);
    return matchedUser?.name?.trim() || "Unnamed CR";
  };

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

  const updateEditForm = (field: keyof EditCompanyFormState, value: string) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const openEditPanel = (company: Company) => {
    setEditingCompanyId(company.company_id);
    setEditForm(toCompanyFormState(company));
    setShowEditPanel(true);
    setEditError(null);
    setEditSuccess(null);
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

  const handleEditSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEditError(null);
    setEditSuccess(null);

    if (!editingCompanyId) {
      setEditError("Please select a company to edit.");
      return;
    }

    const trimmedName = editForm.name.trim();
    const trimmedSector = editForm.sector.trim();
    const ctcMin = Number(editForm.ctc_min_lpa);
    const ctcMax = editForm.ctc_max_lpa.trim() ? Number(editForm.ctc_max_lpa) : undefined;
    const minimumCgpa = Number(editForm.minimum_cgpa);

    if (!trimmedName || !trimmedSector || Number.isNaN(ctcMin) || Number.isNaN(minimumCgpa)) {
      setEditError("Please fill all required fields with valid values.");
      return;
    }

    if (minimumCgpa < 0 || minimumCgpa > 10) {
      setEditError("Minimum CGPA must be between 0 and 10.");
      return;
    }

    if (ctcMax !== undefined && Number.isNaN(ctcMax)) {
      setEditError("Please enter a valid maximum CTC value.");
      return;
    }

    setIsSubmittingEdit(true);

    try {
      const payload = {
        company_id: editingCompanyId,
        name: trimmedName,
        sector: trimmedSector,
        offer_type: editForm.offer_type,
        ctc_min_lpa: ctcMin,
        ...(ctcMax !== undefined ? { ctc_max_lpa: ctcMax } : {}),
        minimum_cgpa: minimumCgpa,
        eligible_branches: parseCsvField(editForm.eligible_branches),
        assigned_crs: parseCsvField(editForm.assigned_crs),
        ...(editForm.website.trim() ? { website: editForm.website.trim() } : {}),
        status: (editForm as any).status
      };

      const response = await fetch("/api/companies", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(errorBody?.error?.message || "Unable to update company");
      }

      setEditSuccess("Company updated successfully.");
      setShowEditPanel(false);
      await queryClient.invalidateQueries({ queryKey: ["companies", season.id] });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to update company";
      setEditError(message);
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Companies</h1>
          <p className="mt-1 text-slate-600">Browse and manage participating companies</p>
        </div>
        {canManageCompanies && (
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
        )}
      </div>

      {createSuccess ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{createSuccess}</div>
      ) : null}

      {createError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{createError}</div>
      ) : null}

      {editSuccess ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{editSuccess}</div>
      ) : null}

      {editError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{editError}</div>
      ) : null}

      {canManageCompanies && showCreatePanel ? (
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

      {canManageCompanies && showEditPanel ? (
        <form
          data-testid="companies-edit-form"
          onSubmit={handleEditSubmit}
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Edit Company</h2>
            <button
              type="button"
              onClick={() => {
                setShowEditPanel(false);
                setEditingCompanyId(null);
                setEditError(null);
              }}
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Name *</span>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => updateEditForm("name", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Sector *</span>
              <input
                type="text"
                required
                value={editForm.sector}
                onChange={(e) => updateEditForm("sector", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Offer Type</span>
              <select
                value={editForm.offer_type}
                onChange={(e) => updateEditForm("offer_type", e.target.value)}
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
                value={editForm.minimum_cgpa}
                onChange={(e) => updateEditForm("minimum_cgpa", e.target.value)}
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
                value={editForm.ctc_min_lpa}
                onChange={(e) => updateEditForm("ctc_min_lpa", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">CTC Max (LPA)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={editForm.ctc_max_lpa}
                onChange={(e) => updateEditForm("ctc_max_lpa", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Eligible Branches (comma-separated)</span>
              <input
                type="text"
                value={editForm.eligible_branches}
                onChange={(e) => updateEditForm("eligible_branches", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Assigned CR UIDs (comma-separated)</span>
              <input
                type="text"
                value={editForm.assigned_crs}
                onChange={(e) => updateEditForm("assigned_crs", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">Website</span>
              <input
                type="url"
                value={editForm.website}
                onChange={(e) => updateEditForm("website", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Status</span>
              <select
                value={(editForm as any).status}
                onChange={(e) => updateEditForm("status" as any, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
              >
                {COMPANY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="companies-edit-submit"
              disabled={isSubmittingEdit}
              className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmittingEdit ? "Saving..." : "Save Changes"}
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

        {usersError ? (
          <p className="text-xs text-slate-500">CR names could not be loaded right now; UIDs will be shown instead.</p>
        ) : null}
      </div>

      {!canManageCompanies && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          Read-only access: company creation and editing are restricted to Convener, Deputy Convener, and Company Manager users.
        </div>
      )}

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
            <div
              key={company.company_id}
              onClick={() => router.push(`/companies/${company.company_id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  router.push(`/companies/${company.company_id}`);
                }
              }}
              role="button"
              tabIndex={0}
              className="rounded-lg border border-slate-200 bg-white p-5 text-left hover:border-brand hover:shadow-lg transition-all"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-slate-900 flex-1">{company.name}</h3>
                <div className="ml-2 flex items-center gap-2">
                  {canManageCompanies && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openEditPanel(company);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  )}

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
              </div>

              <p className="text-sm text-slate-600">{company.sector}</p>

              {upcomingRoundsByCompanyId[company.company_id] ? (
                <div className="mt-3 inline-flex max-w-full items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900">
                  <CalendarDays className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      Upcoming: {upcomingRoundsByCompanyId[company.company_id]?.label?.trim() || upcomingRoundsByCompanyId[company.company_id]?.round_type}
                    </p>
                    <p className="mt-0.5 text-amber-700">
                      {formatUpcomingRoundDate(upcomingRoundsByCompanyId[company.company_id]?.scheduled_at)}
                    </p>
                  </div>
                </div>
              ) : null}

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

              {company.assigned_crs.length > 0 ? (
                <div className="mt-3">
                  <div className="flex flex-wrap gap-2">
                    {company.assigned_crs.map((uid) => (
                      <span
                        key={uid}
                        className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        {getUserDisplayName(uid)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <p className="mt-3 text-xs text-brand font-medium">View Details →</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
