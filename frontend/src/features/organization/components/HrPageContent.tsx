'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BranchesSection } from './BranchesSection';
import { EmployeesManagement } from './EmployeesManagement';

export function HrPageContent() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">RRHH y Ramas</h1>
        <p className="text-muted-foreground">
          Crea ramas o sucursales y asigna empleados directamente a cada rama.
        </p>
      </div>

      <Tabs defaultValue="employees" className="space-y-4">
        <TabsList>
          <TabsTrigger value="employees">Empleados</TabsTrigger>
          <TabsTrigger value="branches">Ramas / Sucursales</TabsTrigger>
        </TabsList>
        <TabsContent value="employees">
          <EmployeesManagement />
        </TabsContent>
        <TabsContent value="branches">
          <BranchesSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
