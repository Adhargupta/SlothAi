import { Trash2Icon, X } from "lucide-react";
import { useEffect, useState } from "react";

function EditedPanel({ selectedElement, onUpdate, onClose, onDelete }) {
  const [values, setValues] = useState(selectedElement);
  useEffect(() => {
    setValues(selectedElement);
  }, [selectedElement]);
  if (!selectedElement || !values) return null;

  const handleChange = (field, value) => {
    const newValues = { ...values, [field]: value };
    if (values.styles && field in values.styles) {
      newValues.styles = { ...values.styles, [field]: value };
    }
    setValues(newValues);
    onUpdate({ [field]: value });
  };
  const handleStyleChange = (styleName, value) => {
    const newStyles = { ...values.styles, [styleName]: value };
    setValues({ ...values, styles: newStyles });
    onUpdate({ styles: { [styleName]: value } });
  };
  return (
    <div id="edited-panel" className="absolute top-4 right-4 w-80 max-w-[calc(100%-2rem)] max-h-[calc(100%-2rem)] overflow-y-auto bg-white rounded-lg shadow-xl border border-gray-200 p-4 z-50 animate-fade-in fade-in">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-800">Edit Element</h3>

        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-full hover:cursor-pointer"
        >
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      <div className="space-y-4 text-black">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Text Content
          </label>

          <textarea
            value={values.text}
            onChange={(e) => handleChange("text", e.target.value)}
            className="w-full text-sm p-2 border border-gray-400 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none min-h-20"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Class Name
          </label>

          <input
            type="text"
            value={values.className || ""}
            onChange={(e) => handleChange("className", e.target.value)}
            className="w-full text-sm p-2 border border-gray-400 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Padding
          </label>
          <input
            type="text"
            value={values.styles.padding}
            onChange={(e) => handleStyleChange("padding", e.target.value)}
            className="w-full text-sm p-2 border border-gray-400 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-gray-500 mb-1">
            Margin
          </label>
          <input
            type="text"
            value={values.styles.margin}
            onChange={(e) => handleStyleChange("margin", e.target.value)}
            className="w-full text-sm p-2 border border-gray-400 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
      <div className="flex items-center">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Font Size
            </label>

            <input
              type="text"
              value={values.styles?.fontSize || ""}
              onChange={(e) => handleStyleChange("fontSize", e.target.value)}
              placeholder="16px"
              className="w-full text-sm p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none text-black"
            />
          </div>
        </div>
        <div onClick={onDelete} className="trash mt-4 mr-3 cursor-pointer bg-gray-200 p-2 text-red-600 transition-all duration-300 ease-in-out hover:scale-105 hover:bg-red-600 hover:text-gray-200 active:scale-95">
          <Trash2Icon size={18} />
        </div>
      </div>

      <div className="flex gap-[7px] items-center">
        {/* Background */}
        <div className="flex-1 max-w-[135px]">
          <label className="block text-sm font-medium text-gray-500 mb-1 ml-1">
            Background
          </label>

          <div className="flex items-center h-10">
            <div className="relative w-full h-full rounded-md border border-gray-300 overflow-hidden cursor-pointer">
              <input
                type="color"
                value={
                  values.styles?.backgroundColor?.startsWith("#")
                    ? values.styles.backgroundColor
                    : "#ffffff"
                }
                onChange={(e) =>
                  handleStyleChange("backgroundColor", e.target.value)
                }
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />

              <div
                className="w-full h-full"
                style={{
                  backgroundColor: values.styles?.backgroundColor || "#ffffff",
                }}
              />
            </div>
          </div>
        </div>
      <div className="flex-1">
        <label className="block text-sm font-medium text-gray-500 mb-1 ml-1">
          Text Color
        </label>

        <div className="flex items-center h-10">
          <div className="relative w-full h-full rounded-md border border-gray-300 overflow-hidden cursor-pointer">
            <input
              type="color"
              value={
                values.styles?.color?.startsWith("#")
                  ? values.styles.color
                  : "#000000"
              }
              onChange={(e) => handleStyleChange("color", e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            <div
              className="w-full h-full"
              style={{
                backgroundColor: values.styles?.color || "#000000",
              }}
            />
          </div>
        </div>
      </div>
      </div>
      </div>

      {/* Text Color */}
    </div>
  );
}

export default EditedPanel;
