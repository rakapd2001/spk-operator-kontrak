import { connection } from "next/server";
import OperatorPerformanceClient from "./OperatorPerformanceClient";

export default async function OperatorPerformancePage() {
  await connection();

  const currentPeriod = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  })
    .formatToParts(new Date())
    .reduce((period, part) => {
      if (part.type === "year") period.year = Number(part.value);
      if (part.type === "month") period.month = Number(part.value);
      return period;
    }, {});

  return (
    <OperatorPerformanceClient
      initialMonth={currentPeriod.month}
      initialYear={currentPeriod.year}
    />
  );
}
