'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import type { ApexOptions } from 'apexcharts'

/**
 * Pembungkus ApexCharts.
 * Apex mengakses `window` saat import, jadi komponen di-load hanya di browser.
 * Di layar sempit bar dibuat horizontal dan tinggi dirapatkan.
 */

const ApexChart = dynamic(() => import('react-apexcharts'), { ssr: false })

export type ChartSeries = { name: string; data: number[] }[]

export function Chart({
  type = 'bar',
  series,
  labels,
  categories,
  height = 260,
  colors = ['#0C66E4', '#22A06B', '#E2A300', '#C9372C', '#8270DB'],
  horizontal = false,
  stacked = false,
  title,
}: {
  type: 'bar' | 'line' | 'area' | 'donut' | 'pie'
  series: ChartSeries | number[]
  labels?: string[]
  categories?: string[]
  height?: number
  colors?: string[]
  horizontal?: boolean
  stacked?: boolean
  title?: string
}) {
  const holderRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [narrow, setNarrow] = useState(false)

  // Render chart hanya saat mendekati viewport (ApexCharts berat) dan pantau lebar layar.
  useEffect(() => {
    const element = holderRef.current
    if (!element) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(element)
    const onResize = () => setNarrow(window.innerWidth <= 700)
    onResize()
    window.addEventListener('resize', onResize)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [])

  const compact = narrow && type === 'bar'
  const isBar = type === 'bar'
  const useHorizontal = horizontal || compact

  const options: ApexOptions = {
    chart: { type, fontFamily: 'Inter, system-ui, sans-serif', toolbar: { show: false }, stacked, animations: { speed: 350 } },
    colors,
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: isBar ? 0 : 2 },
    // Legend donut/pie memakai `labels`, bukan `categories`.
    legend: { show: type === 'donut' || type === 'pie', position: 'bottom', fontSize: '12px', markers: { size: 5 } },
    grid: { borderColor: '#EDEFF2', strokeDashArray: 3 },
    plotOptions: {
      bar: { horizontal: useHorizontal, borderRadius: 4, columnWidth: '55%', barHeight: '65%' },
      pie: { donut: { size: '62%' } },
    },
    xaxis: {
      categories: categories || labels,
      labels: { style: { fontSize: '11px', colors: '#626F86' } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: { labels: { style: { fontSize: '11px', colors: '#626F86' } } },
    tooltip: { theme: 'light' },
    // ApexCharts membaca `title.offsetY` apa adanya, jadi objeknya harus selalu lengkap.
    title: { text: title || '', align: 'left', offsetX: 0, offsetY: 0, margin: title ? 8 : 0, style: { fontSize: '13px', fontWeight: 600 } },
  }

  // Chart non-series (donut/pie) memakai array angka; beri label "series" agar legend tidak kosong.
  const labels2 = labels?.length ? labels : series.map((_, i) => `Item ${i + 1}`)
  if (type === 'donut' || type === 'pie') options.labels = labels2

  const safeHeight = narrow ? Math.min(height, 200) : height

  // react-apexcharts menuntut `series` sesuai tipe chart; tipe dipersempit di pemanggil.
  return (
    <div ref={holderRef} style={{ minHeight: visible ? safeHeight : 0 }}>
      {visible ? <ApexChart options={options} series={series as never} type={type} height={safeHeight} width="100%" /> : null}
    </div>
  )
}
