import { useUI } from '../../store/ui'
import { ClientForm } from './ClientForm'
import { VehicleForm } from './VehicleForm'
import { AppointmentForm, AppointmentView } from './AppointmentForm'
import { WorkOrderForm } from './WorkOrderForm'
import { EmployeeForm, PayAdjustForm, ServiceForm } from './CatalogForms'
import { BonusForm, CampaignForm, CampaignView, MessageForm } from './ClientComms'
import { PurchaseOrderForm, StockAdjustForm, StockItemForm } from './InventoryForms'

/** Единая точка рендера модальных окон создания/редактирования */
export function ModalHost() {
  const modal = useUI((s) => s.modal)
  const close = useUI((s) => s.closeModal)
  if (!modal) return null
  const key = JSON.stringify(modal)
  switch (modal.type) {
    case 'client':
      return <ClientForm key={key} id={modal.id} onClose={close} />
    case 'vehicle':
      return <VehicleForm key={key} id={modal.id} clientId={modal.clientId} onClose={close} />
    case 'appointment':
      return <AppointmentForm key={key} {...modal} onClose={close} />
    case 'appointmentView':
      return <AppointmentView key={key} id={modal.id} onClose={close} />
    case 'workOrder':
      return <WorkOrderForm key={key} {...modal} onClose={close} />
    case 'campaign':
      return <CampaignForm key={key} segment={modal.segment} clientIds={modal.clientIds} templateId={modal.templateId} onClose={close} />
    case 'campaignView':
      return <CampaignView key={key} id={modal.id} onClose={close} />
    case 'message':
      return <MessageForm key={key} clientId={modal.clientId} templateId={modal.templateId} onClose={close} />
    case 'bonus':
      return <BonusForm key={key} clientId={modal.clientId} onClose={close} />
    case 'stockItem':
      return <StockItemForm key={key} id={modal.id} onClose={close} />
    case 'stockAdjust':
      return <StockAdjustForm key={key} id={modal.id} mode={modal.mode} onClose={close} />
    case 'purchase':
      return <PurchaseOrderForm key={key} workOrderId={modal.workOrderId} itemIds={modal.itemIds} onClose={close} />
    case 'payAdjust':
      return <PayAdjustForm key={key} employeeId={modal.employeeId} month={modal.month} kind={modal.kind} onClose={close} />
    case 'service':
      return <ServiceForm key={key} id={modal.id} onClose={close} />
    case 'employee':
      return <EmployeeForm key={key} id={modal.id} onClose={close} />
  }
}
