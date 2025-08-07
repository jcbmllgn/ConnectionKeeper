import { ReactNode } from "react";

interface StatusCardProps {
  title: string;
  value: string;
  icon: ReactNode;
  color: string;
}

export default function StatusCard({ title, value, icon }: StatusCardProps) {
  return (
    <div className="bg-gray-800 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-gray-400 text-sm">{title}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}