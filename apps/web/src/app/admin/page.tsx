"use client";

import { useState } from "react";
import { Activity, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { API_BASE_URL } from "@/lib/api-client";

interface AnalyticsPayload {
  interview_counts: Record<string, number>;
  completion_rate: number;
  average_interview_duration_seconds: number;
  provider_usage: Record<string, number>;
  model_usage: Record<string, number>;
  model_performance: Array<{
    provider_id: string;
    model: string;
    calls: number;
    avg_latency_ms: number;
    error_count: number;
  }>;
  api_failures: number;
  quota_failures: number;
  feature_usage: Record<string, number>;
  system_health: Record<string, string>;
}

export default function AdminPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchAnalytics(authToken: string) {
    const resp = await fetch(`${API_BASE_URL}/api/v1/admin/analytics`, {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: "no-store",
    });
    if (!resp.ok) {
      if (resp.status === 401) {
        setToken(null);
      }
      const body = await resp.json().catch(() => ({}));
      throw new Error(body.detail || `Failed to load analytics (${resp.status})`);
    }
    const data = (await resp.json()) as AnalyticsPayload;
    setAnalytics(data);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resp = await fetch(`${API_BASE_URL}/api/v1/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || "Invalid admin credentials");
      }
      const data = (await resp.json()) as { access_token: string };
      setToken(data.access_token);
      setPassword("");
      await fetchAnalytics(data.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleRefresh() {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      await fetchAnalytics(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      title="Private Admin Dashboard"
      subtitle="Environment-protected operational analytics. Zero candidate transcripts, resumes, or API keys are exposed."
      actions={
        token && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setToken(null);
                setAnalytics(null);
              }}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        )
      }
    >
      {error && (
        <Alert variant="error" className="mb-6">
          {error}
        </Alert>
      )}

      {!token ? (
        <Card className="mx-auto max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-slate-900" />
              Administrator Sign In
            </CardTitle>
            <CardDescription>
              Use credentials configured via <code>ADMIN_USERNAME</code> and{" "}
              <code>ADMIN_PASSWORD</code> environment variables.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="adminUser">
                  Username
                </label>
                <Input
                  id="adminUser"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="adminPass">
                  Password
                </label>
                <Input
                  id="adminPass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In to Admin Dashboard"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : analytics ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Interviews Started</CardDescription>
                <CardTitle className="text-2xl">{analytics.interview_counts.started ?? 0}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Completed: {analytics.interview_counts.completed ?? 0} · Interrupted:{" "}
                {analytics.interview_counts.interrupted ?? 0}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Completion Rate</CardDescription>
                <CardTitle className="text-2xl">{analytics.completion_rate}%</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Avg duration: {analytics.average_interview_duration_seconds}s
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>API & Quota Failures</CardDescription>
                <CardTitle className="text-2xl">{analytics.api_failures}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Quota failures: {analytics.quota_failures}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>System Health</CardDescription>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Activity className="h-4 w-4 text-emerald-600" />
                  DB: {analytics.system_health.database}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Code runner: {analytics.system_health.code_runner}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Provider & Feature Usage</CardTitle>
                <CardDescription>Opt-in anonymous operational counts only.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">By Provider</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(analytics.provider_usage).length === 0 ? (
                      <span className="text-xs text-slate-500">No telemetry events recorded yet.</span>
                    ) : (
                      Object.entries(analytics.provider_usage).map(([prov, count]) => (
                        <Badge key={prov} variant="outline">
                          {prov}: {count}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">By Feature</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(analytics.feature_usage).length === 0 ? (
                      <span className="text-xs text-slate-500">No feature telemetry yet.</span>
                    ) : (
                      Object.entries(analytics.feature_usage).map(([feat, count]) => (
                        <Badge key={feat} variant="primary">
                          {feat}: {count}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Model Performance</CardTitle>
                <CardDescription>Latency and error rates across consented runs.</CardDescription>
              </CardHeader>
              <CardContent>
                {analytics.model_performance.length === 0 ? (
                  <p className="text-xs text-slate-500">No model metrics recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {analytics.model_performance.map((mp) => (
                      <div
                        key={`${mp.provider_id}-${mp.model}`}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{mp.model}</span>{" "}
                          <span className="text-slate-500">({mp.provider_id})</span>
                        </div>
                        <div className="text-slate-600">
                          {mp.calls} calls · {mp.avg_latency_ms} ms · {mp.error_count} errs
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
