import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { apiClient } from "./apiClient";
import type { ApiUser } from "./api";

type OptionsPayload<T> = { options: T; challengeId: string };

export const passkeysSupported = () => browserSupportsWebAuthn();

export const passkeyApi = {
  async register(): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post<OptionsPayload<PublicKeyCredentialCreationOptionsJSON>>(
      "passkey-register-options",
      {}
    );
    if (!res.success || !res.data) {
      return { success: false, message: res.message ?? "Gagal memulai pendaftaran passkey." };
    }
    try {
      const response = await startRegistration({ optionsJSON: res.data.options });
      const saved = await apiClient.post("passkey-register", {
        challengeId: res.data.challengeId,
        response,
      });
      return {
        success: saved.success,
        message: saved.message ?? (saved.success ? "Passkey terdaftar." : "Gagal mendaftarkan passkey."),
      };
    } catch {
      return { success: false, message: "Pendaftaran passkey dibatalkan atau tidak didukung perangkat ini." };
    }
  },

  async login(): Promise<{ success: boolean; message: string; user?: ApiUser }> {
    const res = await apiClient.post<OptionsPayload<PublicKeyCredentialRequestOptionsJSON>>(
      "passkey-login-options",
      {}
    );
    if (!res.success || !res.data) {
      return { success: false, message: res.message ?? "Gagal memulai login passkey." };
    }
    try {
      const response = await startAuthentication({ optionsJSON: res.data.options });
      const verified = await apiClient.post<ApiUser>("passkey-login", {
        challengeId: res.data.challengeId,
        response,
      });
      const user = verified.user ?? verified.data;
      return {
        success: verified.success && Boolean(user),
        message: verified.message ?? "Login passkey gagal.",
        user,
      };
    } catch {
      return { success: false, message: "Login passkey dibatalkan atau passkey tidak dikenali." };
    }
  },
};
