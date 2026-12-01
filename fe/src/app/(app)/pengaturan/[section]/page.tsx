import { SettingsView } from '@/components/settings'

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  return <SettingsView section={section} />
}
