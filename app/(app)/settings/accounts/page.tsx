"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { ROLES, type Role } from "@/types/auth";

type SettingsUser = {
  uid: string;
  email: string;
  role: Role;
  name?: string;
};

type SettingsUsersResponse = {
  success: boolean;
  data: SettingsUser[];
};

type CreateUserPayload = {
  email: string;
  password: string;
  role: Role;
  name?: string;
};

type UpdateUserNamePayload = {
  uid: string;
  name?: string;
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

type UpdateUserNameResponse = {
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

async function updateSettingsUserName(payload: UpdateUserNamePayload): Promise<SettingsUser> {
  const response = await fetch("/api/settings/users", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    credentials: "include",
    body: JSON.stringify(payload)
  });

  const json = (await response.json()) as UpdateUserNameResponse | ApiErrorResponse;

  if (!response.ok) {
    const errorMessage =
      "error" in json && typeof json.error?.message === "string"
        ? json.error.message
        : "Unable to update name";
    throw new Error(errorMessage);
  }

  if ("data" in json) {
    return json.data;
  }

  throw new Error("Unable to update name");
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
  const { user } = useCurrentUser();
  const isAccountManager = user?.role === "CONVENER" || user?.role === "DEPUTY_CONVENER";
  const isNameEditor = user?.role === "CONVENER" || user?.role === "DEPUTY_CONVENER";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("GENERAL");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editErrorMessage, setEditErrorMessage] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: USERS_QUERY_KEY,
    queryFn: fetchSettingsUsers
  });

  const createUserMutation = useMutation({
    mutationFn: createSettingsUser,
    onSuccess: async () => {
      setEmail("");
      setPassword("");
      setName("");
      setRole("GENERAL");
      setSuccessMessage("Account created successfully.");
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    }
  });

  const updateNameMutation = useMutation({
    mutationFn: updateSettingsUserName,
    onMutate: () => {
      setEditErrorMessage(null);
      setSuccessMessage(null);
    },
    onSuccess: async () => {
      setSuccessMessage("Name updated successfully.");
      setEditingUid(null);
      setEditingName("");
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      await usersQuery.refetch();
    },
    onError: (error) => {
      setEditErrorMessage(error instanceof Error ? error.message : "Unable to update name");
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
      role,
      name: name.trim() || undefined
    });
  }

  function handleEditName(user: SettingsUser) {
    if (!isNameEditor) {
      return;
    }
    setEditingUid(user.uid);
    setEditingName(user.name || "");
    setEditErrorMessage(null);
  }

  function handleSaveName(uid: string) {
    if (updateNameMutation.isPending) {
      return;
    }
    updateNameMutation.mutate({
      uid,
      name: editingName.trim() || undefined
    });
  }

  function handleCancelEdit() {
    setEditingUid(null);
    setEditingName("");
    setEditErrorMessage(null);
  }

  function handleRemoveUser(user: SettingsUser) {
    if (!isAccountManager) {
      return;
    }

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
        {isAccountManager ? (
          <>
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

              <label className="space-y-1 sm:col-span-2">
                <span className="block text-sm font-medium text-slate-700">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="John Doe (optional)"
                  maxLength={255}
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
          </>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Read-only access: account creation and removal are restricted to account managers.
          </div>
        )}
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
          <div className="space-y-4">
            {editErrorMessage ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {editErrorMessage}
              </div>
            ) : null}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Email
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Role
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      UID
                    </th>
                    {isNameEditor || isAccountManager ? (
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Actions
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {users.map((user) => (
                    <tr key={user.uid}>
                      <td className="px-4 py-3 text-sm text-slate-900">{user.email}</td>
                      <td className="px-4 py-3 text-sm">
                        {editingUid === user.uid ? (
                          <div className="flex gap-2 items-center">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(event) => setEditingName(event.target.value)}
                              placeholder="Enter name"
                              maxLength={255}
                              className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm placeholder-slate-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveName(user.uid)}
                              disabled={updateNameMutation.isPending}
                              className="rounded-lg bg-brand px-2.5 py-1 text-xs font-medium text-white transition-all hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {updateNameMutation.isPending ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              disabled={updateNameMutation.isPending}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 group">
                            <span className="text-slate-600">
                              {user.name ? user.name : <span className="text-slate-400 italic">(No name)</span>}
                            </span>
                            {isNameEditor && editingUid !== user.uid && (
                              <button
                                type="button"
                                onClick={() => handleEditName(user)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-all opacity-0 group-hover:opacity-100 hover:bg-slate-50"
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-700">{user.role}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{user.uid}</td>
                      {isNameEditor || isAccountManager ? (
                        <td className="px-4 py-3 text-right">
                          {isAccountManager && (
                            <button
                              type="button"
                              data-testid="settings-accounts-remove-btn"
                              onClick={() => handleRemoveUser(user)}
                              disabled={deleteUserMutation.isPending}
                              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 transition-all hover:border-red-400 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {deleteUserMutation.isPending && deletingUid === user.uid ? "Removing..." : "Remove"}
                            </button>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}