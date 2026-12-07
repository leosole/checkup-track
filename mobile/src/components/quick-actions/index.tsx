import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  radius,
  shadow,
  useAppStyles,
  useTheme,
  type Palette,
} from "../../theme";
import type { QuickActionsProps } from "./types";

const COLLAPSED = 56;
const EXPANDED_WIDTH = 256;
const EXPANDED_HEIGHT = 200;
const TOGGLE = 36;

/**
 * Bottom-right action button that grows into a card holding the record-creation
 * actions and collapses again. Mirrors the web dashboard's quick actions: the
 * plus turns into the collapse chevron and nothing is created while the account
 * lacks `create_records`.
 */
export function QuickActions({
  can_create,
  on_upload_exam,
  on_add_medication,
  on_log_symptom,
}: QuickActionsProps) {
  const { colors } = useTheme();
  const styles = useAppStyles(make_styles);
  const [open, set_open] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: 260,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [open, progress]);

  const card_style = {
    width: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [COLLAPSED, EXPANDED_WIDTH],
    }),
    height: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [COLLAPSED, EXPANDED_HEIGHT],
    }),
    borderRadius: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [COLLAPSED / 2, radius.xl],
    }),
    backgroundColor: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [colors.brand600, colors.surface],
    }),
  };

  const toggle_size = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [COLLAPSED, TOGGLE],
  });
  const toggle_inset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 8],
  });
  const icon_color = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.white, colors.textMuted],
  });
  const line_shift = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 6],
  });

  const actions = [
    { label: "Upload exam", on_select: on_upload_exam },
    { label: "Add medication", on_select: on_add_medication },
    { label: "Log symptom", on_select: on_log_symptom },
  ];

  return (
    <>
      {open ? (
        <Pressable
          style={styles.backdrop}
          accessibilityLabel="Close actions"
          onPress={() => set_open(false)}
        />
      ) : null}

      <View style={styles.shadow_wrap} pointerEvents="box-none">
        <Animated.View style={[styles.card, card_style]}>
          <Animated.View
            style={[styles.content, { opacity: progress }]}
            pointerEvents={open ? "auto" : "none"}
          >
            <Text style={styles.kicker}>Add to your record</Text>
            {actions.map((action) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityState={{ disabled: !can_create }}
                disabled={!can_create}
                onPress={() => {
                  set_open(false);
                  action.on_select();
                }}
                style={({ pressed }) => [
                  styles.action,
                  pressed && can_create ? styles.action_pressed : null,
                  can_create ? null : styles.action_disabled,
                ]}
              >
                <Text style={styles.action_label}>{action.label}</Text>
              </Pressable>
            ))}
          </Animated.View>

          <Animated.View
            style={[
              styles.toggle_wrap,
              {
                width: toggle_size,
                height: toggle_size,
                bottom: toggle_inset,
                right: toggle_inset,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? "Collapse actions" : "Add to your record"}
              accessibilityState={{ expanded: open }}
              hitSlop={4}
              onPress={() => set_open((value) => !value)}
              style={styles.toggle}
            >
              <Animated.View style={styles.icon}>
                <Animated.View
                  style={[
                    styles.icon_line,
                    styles.line_h,
                    { backgroundColor: icon_color, transform: [{ translateY: line_shift }] },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.icon_line,
                    styles.line_v,
                    { backgroundColor: icon_color, transform: [{ translateX: line_shift }] },
                  ]}
                />
              </Animated.View>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </>
  );
}

const make_styles = (colors: Palette) => StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  shadow_wrap: {
    position: "absolute",
    right: 20,
    bottom: 20,
    borderRadius: radius.xl,
    zIndex: 20,
    ...shadow.card,
    elevation: 6,
  },
  card: {
    overflow: "hidden",
  },
  content: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 44,
  },
  kicker: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  action: {
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  action_pressed: { backgroundColor: colors.grayBg },
  action_disabled: { opacity: 0.6 },
  action_label: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.text,
  },
  toggle_wrap: {
    position: "absolute",
  },
  toggle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  icon: {
    width: 24,
    height: 24,
  },
  icon_line: {
    position: "absolute",
    borderRadius: 2,
  },
  line_h: { left: 4, top: 11, width: 16, height: 2 },
  line_v: { left: 11, top: 4, width: 2, height: 16 },
});
