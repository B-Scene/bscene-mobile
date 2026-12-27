import { router, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { BandMemberItem } from "@/api/band/bandManagement";
import { BandBanner } from "@/features/my/BandBanner";
import { MyHeader } from "@/features/my/MyHeader";
import { useBandQuery } from "@/hooks/api/band/useBand";
import {
  useBandMembersQuery,
  useRemoveBandMember,
  useTransferBandOwnership,
} from "@/hooks/api/band/useBandManagement";
import { useActiveBandId } from "@/hooks/api/user/useMyProfiles";
import { AppIcon } from "@/shared/components/AppIcon";
import { AppState } from "@/shared/components/AppState";
import { BandProfileCard } from "@/shared/components/band/BandProfileCard";
import { BottomSheetHandle, BottomSheetModal } from "@/shared/components/BottomSheetModal";
import { ConfirmModal } from "@/shared/components/ConfirmModal";
import { Screen } from "@/shared/components/Screen";
import { Toast } from "@/shared/components/Toast";
import { getPartLabel } from "@/shared/constants/bandLabels";
import { colors, shadows, textStyles } from "@/shared/constants/theme";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";

type MemberRole = "OWNER" | "MEMBER" | "SESSION";

const ROLE_LABEL: Record<MemberRole, string> = {
  OWNER: "운영자",
  MEMBER: "멤버",
  SESSION: "세션",
};

const ROLE_OPTIONS: MemberRole[] = ["OWNER", "MEMBER", "SESSION"];

const getMemberRole = (member: BandMemberItem): MemberRole =>
  member.owner
    ? "OWNER"
    : member.memberType === "SESSION"
    ? "SESSION"
    : "MEMBER";

const getRoleLabel = (member: BandMemberItem) => {
  const typeLabel = member.memberType === "SESSION" ? "세션" : "멤버";

  return member.part
    ? `${typeLabel} · ${getPartLabel(member.part)}`
    : typeLabel;
};

const getMemberName = (member: BandMemberItem) =>
  member.profileNickname ?? "닉네임 없음";

export function BandMemberManageScreen() {
  const activeBand = useActiveBandId();
  const bandId = activeBand.activeBandId;
  const bandQuery = useBandQuery(bandId);
  const membersQuery = useBandMembersQuery(bandId);
  const removeMutation = useRemoveBandMember(bandId);
  const transferMutation = useTransferBandOwnership(bandId);
  const [roleTarget, setRoleTarget] = useState<BandMemberItem | null>(null);
  const [removeTarget, setRemoveTarget] = useState<BandMemberItem | null>(null);
  const [transferTarget, setTransferTarget] = useState<BandMemberItem | null>(
    null,
  );
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const members = membersQuery.data ?? [];
  const activeMembers = members.filter((member) => member.status !== "INVITED");
  const invitedMembers = members.filter(
    (member) => member.status === "INVITED",
  );
  const myProfileId = activeBand.activeBand?.bandMemberProfileId;
  const viewer = members.find(
    (member) => member.bandMemberProfileId === myProfileId,
  );
  const viewerIsOwner = viewer?.owner ?? false;
  const viewerCanManage = viewerIsOwner || viewer?.memberType === "MEMBER";
  const bandName = bandQuery.data?.name ?? "";

  const confirmRemove = async () => {
    if (!removeTarget) return;

    const target = removeTarget;

    setRemoveTarget(null);

    try {
      await removeMutation.mutateAsync(target.userId);
      setToast({
        message: `${getMemberName(target)}님을 내보냈어요`,
        tone: "success",
      });
    } catch (error) {
      setToast({
        message: getApiErrorMessage(error, "요청을 처리하지 못했어요"),
        tone: "error",
      });
    }
  };

  const confirmTransfer = async () => {
    if (!transferTarget) return;

    const target = transferTarget;

    setTransferTarget(null);

    try {
      await transferMutation.mutateAsync(target.userId);
      setToast({
        message: `${getMemberName(target)}님의 역할이 운영자로 변경됐어요`,
        tone: "success",
      });
    } catch (error) {
      setToast({
        message: getApiErrorMessage(error, "요청을 처리하지 못했어요"),
        tone: "error",
      });
    }
  };

  const selectRole = (role: MemberRole) => {
    if (!roleTarget || role === getMemberRole(roleTarget)) return;

    if (role === "OWNER") {
      setTransferTarget(roleTarget);
      setRoleTarget(null);
    }
  };

  if (activeBand.isLoading || membersQuery.isLoading) {
    return (
      <Screen contentStyle={styles.container}>
        <MyHeader title="멤버 관리" />
        <AppState loading title="멤버를 불러오는 중이에요" />
      </Screen>
    );
  }

  if (!bandId || membersQuery.isError) {
    return (
      <Screen contentStyle={styles.container}>
        <MyHeader title="멤버 관리" />
        <AppState title="멤버를 불러오지 못했어요" />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.container}>
      <MyHeader title="멤버 관리" />

      <View style={styles.content}>
        <View style={styles.activeSection}>
          <BandBanner
            bandName={bandName}
            description={`현재 선택된 밴드 · 멤버 ${
              bandQuery.data?.memberCount ?? 0
            }명`}
            profileImageUrl={bandQuery.data?.profileImageUrl}
            action={
              viewerCanManage ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.inviteButton}
                  onPress={() => router.push("/band/my/members/invite" as Href)}
                >
                  <Text style={styles.inviteText}>밴드 초대</Text>
                </Pressable>
              ) : undefined
            }
          />

          <View style={styles.activeList}>
            {activeMembers.map((member) => {
              const isSelf = member.bandMemberProfileId === myProfileId;
              const role = getMemberRole(member);

              return (
                <BandProfileCard
                  key={member.id}
                  name={`${getMemberName(member)}${isSelf ? " (나)" : ""}`}
                  meta={getRoleLabel(member)}
                  action={
                    role === "OWNER"
                      ? { type: "owner", label: ROLE_LABEL.OWNER }
                      : viewerIsOwner
                      ? {
                          type: "role",
                          label: ROLE_LABEL[role],
                          onPress: () => setRoleTarget(member),
                        }
                      : { type: "disabled", label: ROLE_LABEL[role] }
                  }
                />
              );
            })}
          </View>
        </View>

        {invitedMembers.length > 0 ? (
          <>
            <View style={styles.sectionBand} />

            <View style={styles.pendingSection}>
              <Text style={styles.pendingTitle}>초대 대기 멤버</Text>

              <View style={styles.pendingList}>
                {invitedMembers.map((member) => (
                  <BandProfileCard
                    key={member.id}
                    name={member.profileNickname ?? "초대 사용자"}
                    meta="초대 발송됨"
                    action={
                      viewerCanManage
                        ? {
                            type: "action",
                            label: "취소",
                            onPress: () => removeMutation.mutate(member.userId),
                          }
                        : undefined
                    }
                  />
                ))}
              </View>
            </View>
          </>
        ) : null}
      </View>

      <BottomSheetModal
        open={roleTarget !== null}
        onClose={() => setRoleTarget(null)}
      >
        <View style={styles.sheet}>
          <BottomSheetHandle style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>
            {roleTarget ? `${getMemberName(roleTarget)} 님의 역할` : ""}
          </Text>

          <View style={styles.roleList}>
            {ROLE_OPTIONS.map((role) => {
              const currentRole = roleTarget ? getMemberRole(roleTarget) : null;
              const selected = role === currentRole;
              const enabled =
                role === "OWNER" && roleTarget?.memberType === "MEMBER";

              return (
                <Pressable
                  key={role}
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected,
                    disabled: !enabled && !selected,
                  }}
                  disabled={!enabled || selected}
                  style={[
                    styles.roleOption,
                    selected && styles.roleOptionSelected,
                    !enabled && !selected && styles.roleOptionDisabled,
                  ]}
                  onPress={() => selectRole(role)}
                >
                  <Text style={styles.roleLabel}>{ROLE_LABEL[role]}</Text>
                  <AppIcon
                    name={selected ? "checkCircleBand" : "checkEmpty"}
                    size={24}
                  />
                </Pressable>
              );
            })}
          </View>

          <View style={styles.sheetDivider} />

          <Pressable
            accessibilityRole="button"
            style={styles.removeRow}
            onPress={() => {
              setRemoveTarget(roleTarget);
              setRoleTarget(null);
            }}
          >
            <Text style={styles.removeText}>밴드에서 내보내기</Text>
          </Pressable>
        </View>
      </BottomSheetModal>

      <ConfirmModal
        open={removeTarget !== null}
        tone="orange"
        title={
          removeTarget ? `${getMemberName(removeTarget)}님을 내보낼까요?` : ""
        }
        description={`${
          bandName || "밴드"
        }에서 나가게 되며,\n다시 참여하려면 새로 초대해야 해요.`}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />

      <ConfirmModal
        open={transferTarget !== null}
        tone="orange"
        title={
          transferTarget
            ? `${getMemberName(transferTarget)}님을 운영자로 바꿀까요?`
            : ""
        }
        description={"운영자 권한이 넘어가며,\n나는 멤버로 변경돼요."}
        onCancel={() => setTransferTarget(null)}
        onConfirm={() => void confirmTransfer()}
      />

      <Toast
        open={toast !== null}
        message={toast?.message ?? null}
        tone={toast?.tone}
        onClose={closeToast}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingBottom: 24,
    backgroundColor: colors.white,
  },
  content: {
    gap: 24,
  },
  activeSection: {
    paddingHorizontal: 20,
    paddingTop: 26,
  },
  inviteButton: {
    height: 32,
    flexShrink: 0,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.secondary500,
    paddingHorizontal: 15,
  },
  inviteText: {
    ...textStyles.caption3,
    color: colors.white,
  },
  activeList: {
    gap: 12,
    marginTop: 24,
  },
  sectionBand: {
    height: 16,
    backgroundColor: colors.neutral200,
  },
  pendingSection: {
    gap: 16,
  },
  pendingTitle: {
    ...textStyles.body1,
    color: colors.neutral700,
    paddingHorizontal: 20,
  },
  pendingList: {
    gap: 12,
    paddingHorizontal: 20,
  },
  sheet: {
    alignItems: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
    paddingTop: 8,
    paddingBottom: 48,
    paddingHorizontal: 15,
  },
  sheetHandle: {
    width: 44,
    height: 4,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  sheetTitle: {
    ...textStyles.label1,
    marginTop: 20,
    color: colors.neutral900,
    textAlign: "center",
  },
  roleList: {
    alignSelf: "stretch",
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 16,
  },
  roleOption: {
    ...shadows.card,
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingLeft: 16,
    paddingRight: 15,
  },
  roleOptionSelected: {
    borderColor: colors.secondary500,
  },
  roleOptionDisabled: {
    opacity: 0.4,
  },
  roleLabel: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  sheetDivider: {
    alignSelf: "stretch",
    height: 1,
    marginTop: 24,
    backgroundColor: colors.neutral300,
  },
  removeRow: {
    alignSelf: "stretch",
    marginTop: 24,
    paddingHorizontal: 16,
  },
  removeText: {
    ...textStyles.body1,
    color: "#D92D20",
  },
});
