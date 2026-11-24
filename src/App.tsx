import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/toaster'
import { AuthProvider } from '@/contexts/AuthContext'
import { CartProvider } from '@/contexts/CartContext'
import { ScrollToTop } from '@/components/ScrollToTop'
import { StoreLayout } from '@/components/StoreLayout'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AdminLayout } from '@/components/admin/AdminLayout'
import HomePage from '@/pages/HomePage'
import ToolsPage from '@/pages/ToolsPage'
import { SheetYieldCalculator } from '@/components/tools/SheetYieldCalculator'
import { BackgroundRemover } from '@/components/tools/BackgroundRemover'
import { ImageConverter } from '@/components/tools/ImageConverter'
import ColorPaletteGenerator from '@/components/tools/ColorPaletteGenerator'
import { ImageUpscaler } from '@/components/tools/ImageUpscaler'
import { ImageCorrector } from '@/components/tools/ImageCorrector'
import Mockup3DGenerator from '@/components/tools/Mockup3DGenerator'
import { ImageCropper } from '@/components/tools/ImageCropper'
import { ImageVectorizer } from '@/components/tools/ImageVectorizer'
import { QrCodeGenerator } from '@/components/QrCodeGenerator'
import ShopPage from '@/pages/ShopPage'
import ProductPage from '@/pages/ProductPage'
import CartPage from '@/pages/CartPage'
import CheckoutPage from '@/pages/CheckoutPage'
import AuthPage from '@/pages/AuthPage'
import AccountPage from '@/pages/AccountPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import DashboardPage from '@/pages/admin/DashboardPage'
import OrdersPage from '@/pages/admin/OrdersPage'
import ProductsPage from '@/pages/admin/ProductsPage'
import CostCalculatorPage from '@/pages/admin/CostCalculatorPage'
import InventoryPage from '@/pages/admin/InventoryPage'
import FinancePage from '@/pages/admin/FinancePage'
import PayablesPage from '@/pages/admin/PayablesPage'
import CustomersPage from '@/pages/admin/CustomersPage'
import CouponsPage from '@/pages/admin/CouponsPage'
import HeroSlidesPage from '@/pages/admin/HeroSlidesPage'
import PortfolioPage from '@/pages/admin/PortfolioPage'
import DocumentsPage from '@/pages/admin/DocumentsPage'
import SettingsPage from '@/pages/admin/SettingsPage'
import NotFound from '@/pages/NotFound'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <AuthProvider>
            <CartProvider>
              <ScrollToTop />
              <Routes>
                <Route element={<StoreLayout />}>
                  <Route index element={<HomePage />} />
                  <Route path="loja" element={<ShopPage />} />
                  <Route path="ferramentas" element={<ToolsPage />} />
                  <Route element={<ProtectedRoute />}>
                    <Route
                      path="ferramentas/aproveitamento-folhas"
                      element={<SheetYieldCalculator />}
                    />
                    <Route path="ferramentas/gerador-qr-code" element={<QrCodeGenerator />} />
                    <Route path="ferramentas/removedor-fundo" element={<BackgroundRemover />} />
                    <Route path="ferramentas/conversor-imagens" element={<ImageConverter />} />
                    <Route path="ferramentas/paleta-cores" element={<ColorPaletteGenerator />} />
                    <Route path="ferramentas/upscale-imagens" element={<ImageUpscaler />} />
                    <Route path="ferramentas/correcao-imagens" element={<ImageCorrector />} />
                    <Route path="ferramentas/mockup-3d" element={<Mockup3DGenerator />} />
                    <Route path="ferramentas/cortar-imagem" element={<ImageCropper />} />
                    <Route path="ferramentas/vetorizacao-imagem" element={<ImageVectorizer />} />
                  </Route>
                  <Route path="produto/:slug" element={<ProductPage />} />
                  <Route path="p/:slug" element={<ProductPage />} />
                  <Route path="carrinho" element={<CartPage />} />
                  <Route element={<ProtectedRoute />}>
                    <Route path="finalizar-pedido" element={<CheckoutPage />} />
                    <Route path="minha-conta" element={<AccountPage />} />
                  </Route>
                </Route>
                <Route path="entrar" element={<AuthPage />} />
                <Route path="redefinir-senha" element={<ResetPasswordPage />} />
                <Route path="reset-password" element={<ResetPasswordPage />} />
                <Route element={<ProtectedRoute admin />}>
                  <Route path="painel" element={<AdminLayout />}>
                    <Route index element={<DashboardPage />} />
                    <Route path="pedidos" element={<OrdersPage />} />
                    <Route path="produtos" element={<ProductsPage />} />
                    <Route path="custos" element={<CostCalculatorPage />} />
                    <Route path="estoque" element={<InventoryPage />} />
                    <Route path="financeiro" element={<FinancePage />} />
                    <Route path="contas" element={<PayablesPage />} />
                    <Route path="clientes" element={<CustomersPage />} />
                    <Route path="cupons" element={<CouponsPage />} />
                    <Route path="hero" element={<HeroSlidesPage />} />
                    <Route path="portfolio" element={<PortfolioPage />} />
                    <Route path="documentos" element={<DocumentsPage />} />
                    <Route path="configuracoes" element={<SettingsPage />} />
                  </Route>
                </Route>
                <Route path="/login" element={<Navigate to="/entrar" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <Toaster />
            </CartProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  )
}
