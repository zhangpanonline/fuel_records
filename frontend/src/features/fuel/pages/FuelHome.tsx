/** fuel 主页面 — 组装车辆栏 + 录入/编辑表单 + 记录列表。选中车辆与编辑目标提升到此处。 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import AppHeader from '@/shared/ui/AppHeader'
import PullToRefresh from '@/shared/ui/PullToRefresh'
import VehicleBar from '../components/VehicleBar'
import RecordForm from '../components/RecordForm'
import RecordList from '../components/RecordList'
import { useVehicles } from '../hooks'
import { fuelKeys } from '../hooks'
import type { FuelRecord } from '../types'
import styles from './FuelHome.module.css'

export default function FuelHome() {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editing, setEditing] = useState<FuelRecord | null>(null)
  const qc = useQueryClient()
  const vehiclesQuery = useVehicles()
  const vehicles = vehiclesQuery.data ?? []
  const currentVehicle = vehicles.find((v) => v.id === selectedId)

  // 下拉刷新 = 让 fuel 域所有查询失效重取
  const handleRefresh = () => qc.invalidateQueries({ queryKey: fuelKeys.all })

  function handleSelect(id: number) {
    setSelectedId(id)
    setEditing(null) // 切车时放弃编辑，避免把 A 车记录改到 B 车
  }

  function handleEdit(record: FuelRecord) {
    setEditing(record)
    window.scrollTo({ top: 0, behavior: 'smooth' }) // 表单在页顶，滚回去让用户看到
  }

  return (
    <div className="page">
      <AppHeader title="油耗" />
      <main className={styles.body}>
        <PullToRefresh onRefresh={handleRefresh}>
        <VehicleBar selectedId={selectedId} onSelect={handleSelect} />

        {currentVehicle ? (
          <>
            {/* key 变化 → 表单重挂载 → state 从 editing 初始化，无需 useEffect 同步 */}
            <RecordForm
              key={editing?.id ?? 'new'}
              vehicleId={currentVehicle.id}
              vehicleName={currentVehicle.name}
              editing={editing}
              onDone={() => setEditing(null)}
            />
            <RecordList vehicleId={currentVehicle.id} onEdit={handleEdit} />
          </>
        ) : (
          <div className={styles.placeholder}>
            <p>添加一辆车后即可开始记录加油</p>
          </div>
        )}
        </PullToRefresh>
      </main>
    </div>
  )
}
