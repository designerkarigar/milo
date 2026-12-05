import React, { useState } from "react";
import {
  CModal,
  CModalHeader,
  CModalBody,
} from "@coreui/react";

export const useImageModal = () => {
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState("");

  const openImageModal = (imageUrl) => {
    setSelectedImage(imageUrl);
    setImageModalVisible(true);
  };

  const ImageModal = () => (
    <CModal
      visible={imageModalVisible}
      onClose={() => setImageModalVisible(false)}
      alignment="center"
      size="xl"
    >
      <CModalHeader>
        <h5>Image Preview</h5>
      </CModalHeader>
      <CModalBody className="text-center">
        <img
          src={selectedImage}
          alt="Preview"
          style={{
            width: "100%",
            height: "auto",
            maxHeight: "80vh",
            objectFit: "contain",
          }}
          onError={(e) => {
            e.target.src = "https://via.placeholder.com/400?text=Image+Not+Found";
          }}
        />
      </CModalBody>
    </CModal>
  );

  return { openImageModal, ImageModal };
};

export const formatDate = (timestamp) => {
  if (!timestamp) return "N/A";
  return new Date(timestamp).toLocaleString();
};

/**
 * A list field for display. Records store lists as arrays, but older ones (and the edit forms) use comma-separated
 * text — render either, never crash on a string.
 */
export const asList = (value) => {
  if (Array.isArray(value)) return value.filter((item) => item !== null && item !== undefined && item !== "");
  if (typeof value === "string") return parseList(value);
  return [];
};

/** One opening-hours slot: "9am-5pm" text or { from, to }; anything else shows a dash. */
export const formatHoursSlot = (slot) => {
  if (typeof slot === "string") return slot;
  if (slot && slot.from && slot.to) return `${slot.from} - ${slot.to}`;
  return "—";
};

/** Comma-separated form text → trimmed list without empty entries (what the edit forms save). */
export const parseList = (text) =>
  String(text || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

