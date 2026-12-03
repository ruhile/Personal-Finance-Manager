import React, { useEffect, useRef } from "react";
import { Chart, registerables } from "chart.js";

Chart.register(...registerables);

const ChartCanvas = ({
  type,
  data,
  options,
  ariaLabel = "Financial chart",
  height = 280,
}) => {
  const canvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return undefined;
    }

    chartInstanceRef.current = new Chart(ctx, {
      type,
      data,
      options,
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [type, data, options]);

  return (
    <div className="chart-canvas-wrapper" style={{ height }}>
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
};

export default ChartCanvas;
