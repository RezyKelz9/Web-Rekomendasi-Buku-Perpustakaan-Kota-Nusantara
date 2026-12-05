import { apiClient } from "./apiClient";

export interface SurveyStatus {
  tourCompleted: boolean;
  responded: boolean;
  score?: number;
}

export interface SurveyResult {
  id: number;
  nama_lengkap: string;
  email: string;
  jenis_anggota?: string | null;
  answers: number[];
  score: number;
  created_at: string;
}

export const surveyApi = {
  async status(): Promise<SurveyStatus | null> {
    const res = await apiClient.get<SurveyStatus>("survey");
    return res.success ? res.data ?? null : null;
  },

  async results(): Promise<SurveyResult[]> {
    const res = await apiClient.get<SurveyResult[]>("survey-results");
    return res.success ? res.data ?? [] : [];
  },

  async completeTour(): Promise<boolean> {
    const res = await apiClient.post("tour-complete", {});
    return res.success;
  },

  async submit(answers: number[]): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post("survey", { answers });
    return { success: res.success, message: res.message ?? "Gagal menyimpan survei." };
  },
};
