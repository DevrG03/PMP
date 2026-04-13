"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";

import { ROLES, type Role } from "@/types/auth";

type SettingsUser = {
  uid: string;
  email: string;
  role: Role;
};

type SettingsUsersResponse = {
  success: boolean;
  data: SettingsUser[];
};

type CreateUserPayload = {
  email: string;
  password: string;
  role: Role;
};

type ApiErrorResponse = {
  success: false;
  error?: {
    message?: string;
  };
};

type CreateUserResponse = {
  success: true;
  data: SettingsUser;
};

type DeleteUserPayload = {
  uid: string;
};

type DeleteUserResponse = {
  success: true;
};

const USERS_QUERY_KEY = ["settingsUsers"] as const;

async function fetchSettingsUsers(): Promise<SettingsUser[]> {
  const response = await fetch("/api/settings/users", {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to load accounts");
  }

  const json = (await response.json()) as SettingsUsersResponse;
  return json.data;
}

async function createSettingsUser(payload: CreateUserPayload): Promise<SettingsUser> {
  const response = await fetch("/api/settings/users", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify(payload)
  });

  const json = (await response.json()) as CreateUserResponse | ApiErrorResponse;

  if (!response.ok) {
    const errorMessage =
      "error" in json && typeof json.error?.message === "string"
        ? json.error.message
        : "Unable to create account";
    throw new Error(errorMessage);
  }

  if ("data" in json) {
    return json.data;
  }

  throw new Error("Unable to create account");
}

async function deleteSettingsUser(payload: DeleteUserPayload): Promise<void> {
  const response = await fetch("/api/settings/users", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify(payload)
  });

  const json = (await response.json()) as DeleteUserResponse | ApiErrorResponse;

  if (!response.ok) {
    const errorMessage =
      "error" in json && typeof json.error?.message === "string"
        ? json.error.message
        : "Unable to remove account";
    throw new Error(errorMessage);
  }
}

export default function SettingsAccountsPage() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("GENERAL");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: USERS_QUERY_KEY,
    queryFn: fetchSettingsUsers
  });

  const createUserMutation = useMutation({
    mutationFn: createSettingsUser,
    onSuccess: async () => {
      setEmail("");
      setPassword("");
      setRole("GENERAL");
      setSuccessMessage("Account created successfully.");
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    }
  });

  const deleteUserMutation = useMutation({
    mutationFn: deleteSettingsUser,
    onMutate: ({ uid }) => {
      setDeleteErrorMessage(null);
      setSuccessMessage(null);
      setDeletingUid(uid);
    },
    onSuccess: async () => {
      setSuccessMessage("Account removed successfully.");
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      await usersQuery.refetch();
    },
    onError: (error) => {
      setDeleteErrorMessage(error instanceof Error ? error.message : "Unable to remove account");
    },
    onSettled: () => {
      setDeletingUid(null);
    }
  });

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccessMessage(null);
    createUserMutation.mutate({
      email: email.trim(),
      password,
      role
    });
  }

  function handleRemoveUser(user: SettingsUser) {
    if (deleteUserMutation.isPending) {
      return;
    }

    const confirmed = window.confirm(`Are you sure you want to remove ${user.email}?`);

    if (!confirmed) {
      return;
    }

    deleteUserMutation.mutate({ uid: user.uid });
  }

  return (
    <div className="space-y-6" data-testid="settings-accounts-page">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Accounts</h1>
        <p className="mt-1 text-slate-600">Manage SPC user accounts and access roles.</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Create Account</h2>
        <p className="mt-1 text-sm text-slate-600">Add a new user with an initial role.</p>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="block text-sm font-medium text-slate-700">Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-sm font-medium text-slate-700">Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 6 characters"
              minLength={6}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-sm font-medium text-slate-700">Role</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            >
              {ROLES.map((roleOption) => (
                <option key={roleOption} value={roleOption}>
                  {roleOption}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              data-testid="settings-accounts-create-btn"
              disabled={createUserMutation.isPending}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition-all hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {createUserMutation.isPending ? "Creating..." : "Create Account"}
            </button>

            {successMessage ? <p className="text-sm text-emerald-700">{successMessage}</p> : null}
          </div>
        </form>

        {createUserMutation.error ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {createUserMutation.error instanceof Error
              ? createUserMutation.error.message
              : "Unable to create account"}
          </div>
        ) : null}

        {deleteErrorMessage ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {deleteErrorMessage}
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Existing Users</h2>
          <button
            type="button"
            onClick={() => usersQuery.refetch()}
            disabled={usersQuery.isFetching}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-all hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {usersQuery.isFetching ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {usersQuery.error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium text-red-900">Error loading accounts</p>
              <p className="text-sm text-red-800">
                {usersQuery.error instanceof Error ? usersQuery.error.message : "Unknown error"}
              </p>
            </div>
          </div>
        ) : usersQuery.isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center">
            <p className="text-sm text-slate-600">No accounts found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Email
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    UID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Role
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {users.map((user) => (
                  <tr key={user.uid}>
                    <td className="px-4 py-3 text-sm text-slate-900">{user.email}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{user.uid}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{user.role}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        data-testid="settings-accounts-remove-btn"
                        onClick={() => handleRemoveUser(user)}
                        disabled={deleteUserMutation.isPending}
                        className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 transition-all hover:border-red-400 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {deleteUserMutation.isPending && deletingUid === user.uid ? "Removing..." : "Remove"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}