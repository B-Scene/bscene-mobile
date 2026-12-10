import type { AxiosError } from "axios";
import { router } from "expo-router";
import { Check, ChevronLeft } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useOAuthSignup, useSignup } from "@/hooks/api/auth/useAuth";
import { colors } from "@/shared/constants/theme";
import { secureTokenStorage } from "@/shared/utils/secureTokenStorage";
import { useAuthStore } from "@/stores/useAuthStore";
import { useOAuthSignupStore } from "@/stores/useOAuthSignupStore";

type SignupForm = {
  email: string;
  password: string;
  passwordConfirm: string;
  name: string;
  birth: string;
  gender: string;
};

type ApiErrorResponse = {
  message?: string;
};

const initialForm: SignupForm = {
  email: "",
  password: "",
  passwordConfirm: "",
  name: "",
  birth: "",
  gender: "",
};

const getApiErrorMessage = (error: unknown, fallbackMessage: string) => {
  const axiosError = error as AxiosError<ApiErrorResponse>;

  return axiosError.response?.data?.message ?? fallbackMessage;
};

const onlyNumbers = (value: string, maxLength?: number) => {
  const nextValue = value.replace(/\D/g, "");

  return typeof maxLength === "number"
    ? nextValue.slice(0, maxLength)
    : nextValue;
};

export function SignupScreen() {
  const [form, setForm] = useState<SignupForm>(initialForm);
  const signupMutation = useSignup();
  const oauthSignupMutation = useOAuthSignup();
  const setSession = useAuthStore((state) => state.setSession);
  const { signupToken, socialEmail, provider, clearOAuthSignup } =
    useOAuthSignupStore();
  const isSocialSignup = Boolean(signupToken);
  const displayEmail = isSocialSignup ? socialEmail ?? "" : form.email;

  const isPasswordValid = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^\w\s]).{8,20}$/.test(
    form.password
  );
  const isPasswordSame =
    form.password.length > 0 &&
    form.passwordConfirm.length > 0 &&
    form.password === form.passwordConfirm;
  const isPending = signupMutation.isPending || oauthSignupMutation.isPending;

  const isFormValid = useMemo(() => {
    return Boolean(
      displayEmail.trim() &&
        (isSocialSignup || (isPasswordValid && isPasswordSame)) &&
        form.name.trim() &&
        form.birth.length === 6 &&
        form.gender.length === 1
    );
  }, [
    displayEmail,
    form.birth,
    form.gender,
    form.name,
    isPasswordSame,
    isPasswordValid,
    isSocialSignup,
  ]);

  const handleChange = (key: keyof SignupForm, value: string) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const handleSignup = () => {
    if (!isFormValid || isPending) return;

    if (isSocialSignup) {
      if (!signupToken) return;

      oauthSignupMutation.mutate(
        {
          signupToken,
          name: form.name.trim(),
          birthDatePrefix: form.birth,
          genderCode: form.gender,
          terms: [
            { termId: 1, agreed: true },
            { termId: 2, agreed: true },
          ],
        },
        {
          onSuccess: async (session) => {
            await setSession(session);
            if (provider) {
              await secureTokenStorage.setLastOAuthProvider(provider);
            }
            clearOAuthSignup();
            router.replace("/onboarding/agreement");
          },
          onError: (error) => {
            Alert.alert(
              "소셜 회원가입 실패",
              getApiErrorMessage(error, "소셜 회원가입에 실패했습니다.")
            );
          },
        }
      );

      return;
    }

    signupMutation.mutate(
      {
        loginId: form.email.trim(),
        password: form.password,
        passwordConfirm: form.passwordConfirm,
        name: form.name.trim(),
        birthDatePrefix: form.birth,
        genderCode: form.gender,
        termAgreements: [
          { termId: 1, agreed: true },
          { termId: 2, agreed: true },
        ],
      },
      {
        onSuccess: () => {
          Alert.alert("회원가입 완료", "로그인 후 B:Scene을 시작해 주세요.", [
            {
              text: "확인",
              onPress: () => router.replace("/login"),
            },
          ]);
        },
        onError: (error) => {
          Alert.alert(
            "회원가입 실패",
            getApiErrorMessage(error, "회원가입에 실패했습니다.")
          );
        },
      }
    );
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardAvoiding}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로가기"
            hitSlop={12}
            style={styles.headerSide}
            onPress={() => router.back()}
          >
            <ChevronLeft size={24} color={colors.neutral900} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {isSocialSignup ? "소셜 회원가입" : "회원가입"}
          </Text>
          <View style={styles.headerSide} />
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View style={styles.form}>
            <SignupField
              label="아이디(이메일)"
              required
              value={displayEmail}
              placeholder="로그인에 사용할 이메일을 입력해주세요"
              keyboardType="email-address"
              editable={!isSocialSignup}
              onChangeText={(value) => handleChange("email", value)}
            />

            {!isSocialSignup ? (
              <>
                <View>
                  <SignupField
                    label="비밀번호"
                    required
                    value={form.password}
                    placeholder="비밀번호를 입력해주세요"
                    secureTextEntry
                    onChangeText={(value) => handleChange("password", value)}
                  />
                  <ValidationText
                    active={isPasswordValid}
                    text="영문/숫자/특수문자 포함 8~20자"
                  />
                </View>

                <View>
                  <SignupField
                    label="비밀번호 확인"
                    required
                    value={form.passwordConfirm}
                    placeholder="비밀번호를 한번 더 입력해주세요"
                    secureTextEntry
                    onChangeText={(value) =>
                      handleChange("passwordConfirm", value)
                    }
                  />
                  <ValidationText
                    active={isPasswordSame}
                    text="비밀번호가 일치합니다."
                  />
                </View>
              </>
            ) : null}

            <SignupField
              label="이름"
              required
              value={form.name}
              placeholder="이름을 입력해주세요"
              onChangeText={(value) => handleChange("name", value)}
            />
            <Text style={styles.description}>
              밴드모드에서는 실명이 사용됩니다.
            </Text>

            <View>
              <FieldLabel required>생년월일/성별</FieldLabel>
              <Text style={styles.description}>
                생년월일과 성별(주민번호 뒤 첫번째 숫자)을 입력해주세요.
              </Text>
              <View style={styles.birthRow}>
                <TextInput
                  value={form.birth}
                  placeholder="YYMMDD"
                  placeholderTextColor={colors.neutral400}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[styles.input, styles.birthInput]}
                  onChangeText={(value) =>
                    handleChange("birth", onlyNumbers(value, 6))
                  }
                />
                <Text style={styles.dash}>-</Text>
                <TextInput
                  value={form.gender}
                  keyboardType="number-pad"
                  maxLength={1}
                  style={[styles.input, styles.genderInput]}
                  textAlign="center"
                  onChangeText={(value) =>
                    handleChange("gender", onlyNumbers(value, 1))
                  }
                />
                <View style={styles.maskDots}>
                  {Array.from({ length: 6 }).map((_, index) => (
                    <View key={index} style={styles.maskDot} />
                  ))}
                </View>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={!isFormValid || isPending}
              style={({ pressed }) => [
                styles.submitButton,
                isFormValid ? styles.submitEnabled : styles.submitDisabled,
                pressed && isFormValid && styles.pressed,
              ]}
              onPress={handleSignup}
            >
              <Text
                style={[
                  styles.submitText,
                  isFormValid
                    ? styles.submitTextEnabled
                    : styles.submitTextDisabled,
                ]}
              >
                {isPending ? "가입 중..." : "가입완료"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FieldLabel({
  children,
  required,
}: {
  children: string;
  required?: boolean;
}) {
  return (
    <Text style={styles.fieldLabel}>
      {children}
      {required ? <Text style={styles.required}>*</Text> : null}
    </Text>
  );
}

function SignupField({
  label,
  required,
  value,
  placeholder,
  editable = true,
  keyboardType,
  secureTextEntry,
  onChangeText,
}: {
  label: string;
  required?: boolean;
  value: string;
  placeholder: string;
  editable?: boolean;
  keyboardType?: "default" | "email-address";
  secureTextEntry?: boolean;
  onChangeText: (value: string) => void;
}) {
  return (
    <View>
      <FieldLabel required={required}>{label}</FieldLabel>
      <TextInput
        value={value}
        placeholder={placeholder}
        placeholderTextColor={colors.neutral400}
        editable={editable}
        autoCapitalize="none"
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        style={[styles.input, !editable && styles.disabledInput]}
        onChangeText={onChangeText}
      />
    </View>
  );
}

function ValidationText({ active, text }: { active: boolean; text: string }) {
  return (
    <View style={styles.validationRow}>
      <Check size={14} color={active ? colors.primary400 : colors.neutral400} />
      <Text style={[styles.validationText, active && styles.validationActive]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.white,
  },
  keyboardAvoiding: {
    flex: 1,
  },
  header: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  headerSide: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: colors.neutral900,
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 20,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 32,
  },
  form: {
    gap: 16,
  },
  fieldLabel: {
    color: colors.neutral900,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 8,
  },
  required: {
    color: colors.error,
  },
  description: {
    color: colors.neutral500,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 18,
    marginBottom: 8,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 8,
    backgroundColor: colors.white,
    color: colors.neutral900,
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  disabledInput: {
    backgroundColor: colors.neutral100,
    color: colors.neutral500,
  },
  validationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  validationText: {
    color: colors.neutral400,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 18,
  },
  validationActive: {
    color: colors.primary400,
  },
  birthRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  birthInput: {
    width: 177,
  },
  genderInput: {
    width: 43,
    paddingHorizontal: 0,
  },
  dash: {
    color: colors.neutral900,
    fontSize: 15,
    fontWeight: "600",
  },
  maskDots: {
    flexDirection: "row",
    gap: 8,
  },
  maskDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.neutral600,
  },
  submitButton: {
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  submitEnabled: {
    backgroundColor: colors.primary400,
  },
  submitDisabled: {
    backgroundColor: colors.neutral300,
  },
  submitText: {
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 20,
  },
  submitTextEnabled: {
    color: colors.white,
  },
  submitTextDisabled: {
    color: colors.neutral600,
  },
  pressed: {
    opacity: 0.82,
  },
});
