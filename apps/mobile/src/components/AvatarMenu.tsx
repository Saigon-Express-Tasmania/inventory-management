import * as React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

export interface AvatarMenuItem {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface AvatarMenuProps {
  visible: boolean;
  onClose: () => void;
  items: AvatarMenuItem[];
}

/** A lightweight bottom-anchored menu built on RN's own Modal -- no
 * bottom-sheet library dependency for a 3-item static menu. */
export function AvatarMenu({ visible, onClose, items }: AvatarMenuProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={styles.sheet}>
          {items.map((item, index) => (
            <Pressable
              key={item.label}
              style={[styles.item, index < items.length - 1 && styles.itemBorder]}
              onPress={() => {
                onClose();
                item.onPress();
              }}
            >
              <Text style={[styles.itemText, item.destructive && styles.destructiveText]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: "white",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
    paddingTop: 8,
  },
  item: {
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  itemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e5e5",
  },
  itemText: {
    fontSize: 16,
  },
  destructiveText: {
    color: "#dc2626",
  },
});
