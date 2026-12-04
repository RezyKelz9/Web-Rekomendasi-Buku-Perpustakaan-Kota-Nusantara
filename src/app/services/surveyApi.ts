import { apiClient } from "./apiClient";

export interface SurveyStatus {
  tourCompleted: boolean;
  responded: boolean;
  score?: number;
}

export const surveyApi = {
  async status(): Promise<SurveyStatus | null> {
    const res = await apiClient.get<SurveyStatus>("survey");
    return res.success ? res.data ?? null : null;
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
