import React from "react";
import { RiDeleteBin6Line } from "react-icons/ri";

interface BtnDeleteProps {
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}

export default function BtnDelete({ onClick, disabled = false, title }: BtnDeleteProps) {
  return (
    <div>
      {/* El title va en el span: los botones deshabilitados no muestran tooltip en todos los navegadores. */}
      <span title={title}>
        <button
          onClick={onClick}
          disabled={disabled}
          aria-disabled={disabled}
          aria-label={title}
          className={`px-3 py-2 rounded-sm shadow-md transition text-bold ${
            disabled
              ? "bg-gray-200 text-gray-400 cursor-not-allowed"
              : "bg-red-300/50 hover:bg-red-300 text-red-600 cursor-pointer"
          }`}
        >
          <RiDeleteBin6Line size={16} />
        </button>
      </span>
    </div>
  );
}
