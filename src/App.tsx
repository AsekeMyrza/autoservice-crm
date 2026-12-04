import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { Sidebar } from './components/layout/Sidebar'
import { Topbar } from './components/layout/Topbar'
import { CommandPalette } from './components/layout/CommandPalette'
import { ModalHost } from './components/forms/ModalHost'
import { Toaster } from './components/ui/overlays'
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import ClientDetail from './pages/ClientDetail'
import Vehicles from './pages/Vehicles'
import VehicleDetail from './pages/VehicleDetail'
import Appointments from './pages/Appointments'
import WorkOrders from './pages/WorkOrders'
import WorkOrderDetail from './pages/WorkOrderDetail'
import Services from './pages/Services'
import Employees from './pages/Employees'
import SettingsPage from './pages/Settings'
import NotFound from './pages/NotFound'
import Booking from './pages/Booking'
import Inventory from './pages/Inventory'
import PrintDoc from './pages/PrintDoc'
import PrintPayslip from './pages/PrintPayslip'
import EmployeeDetail from './pages/EmployeeDetail'

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Печатные формы — отдельная вкладка без интерфейса CRM
  if (pathname.startsWith('/print/'))
    return (
      <Routes>
        <Route path="/print/work-order/:id" element={<PrintDoc />} />
        <Route path="/print/payslip/:id" element={<PrintPayslip />} />
      </Routes>
    )

  // Публичная страница онлайн-записи — без интерфейса CRM
  if (pathname.startsWith('/booking'))
    return (
      <>
        <Booking />
        <Toaster />
      </>
    )

  return (
    <div className="min-h-dvh">
      <Sidebar />
      <div className="lg:pl-[264px]">
        <Topbar />
        <main key={pathname} className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientDetail />} />
            <Route path="/vehicles" element={<Vehicles />} />
            <Route path="/vehicles/:id" element={<VehicleDetail />} />
            <Route path="/appointments" element={<Appointments />} />
            <Route path="/work-orders" element={<WorkOrders />} />
            <Route path="/work-orders/:id" element={<WorkOrderDetail />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/services" element={<Services />} />
            <Route path="/employees" element={<Employees />} />
            <Route path="/employees/:id" element={<EmployeeDetail />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
      <CommandPalette />
      <ModalHost />
      <Toaster />
    </div>
  )
}
