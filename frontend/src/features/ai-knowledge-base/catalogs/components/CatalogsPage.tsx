'use client';

import { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Library,
  Loader2,
  Pencil,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePermission } from '@/hooks/usePermission';
import {
  useCatalogs,
  useCreateCatalog,
  useUpdateCatalog,
} from '../hooks/useCatalogs';
import { catalogLabel, type CatalogDto } from '../types/catalog.types';

export function CatalogsPage() {
  const catalogsQuery = useCatalogs('all');
  const createCatalog = useCreateCatalog();
  const updateCatalog = useUpdateCatalog();
  const { can } = usePermission();
  const canEdit = can('products.update');
  const [search, setSearch] = useState('');
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [keyword, setKeyword] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [paginas, setPaginas] = useState('');
  const [isActive, setIsActive] = useState(true);
  const isSaving = createCatalog.isPending || updateCatalog.isPending;

  const catalogs = useMemo(() => {
    const items = catalogsQuery.data?.data ?? [];
    const query = search.trim().toLowerCase();
    if (!query) {
      return items;
    }
    return items.filter((catalog) =>
      [catalog.keyword, catalog.archivo, catalog.driveUrl]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query))
    );
  }, [catalogsQuery.data, search]);

  const closeDialog = () => {
    setDialogMode(null);
    setEditingId(null);
  };

  const openCreate = () => {
    setDialogMode('create');
    setEditingId(null);
    setKeyword('');
    setDriveUrl('');
    setPaginas('');
    setIsActive(true);
  };

  const openEdit = (catalog: CatalogDto) => {
    setDialogMode('edit');
    setEditingId(catalog.id);
    setKeyword(catalog.keyword ?? '');
    setDriveUrl(catalog.driveUrl ?? '');
    setPaginas(catalog.paginas?.toString() ?? '');
    setIsActive(catalog.isActive);
  };

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialogMode) {
      return;
    }
    if (dialogMode === 'create' && !keyword.trim()) {
      toast.error('Ingresa un nombre para el catálogo');
      return;
    }
    let parsedPaginas: number | null = null;
    if (paginas.trim()) {
      const value = Number(paginas);
      if (!Number.isFinite(value) || value <= 0) {
        toast.error('El número de páginas debe ser mayor que cero');
        return;
      }
      parsedPaginas = Math.trunc(value);
    }

    const payload = {
      keyword: keyword.trim() || null,
      driveUrl: driveUrl.trim() || null,
      paginas: parsedPaginas,
      isActive,
    };

    if (dialogMode === 'create') {
      createCatalog.mutate(
        { ...payload, keyword: keyword.trim() },
        { onSuccess: closeDialog }
      );
      return;
    }
    if (editingId === null) {
      return;
    }
    updateCatalog.mutate(
      { id: editingId, payload },
      { onSuccess: closeDialog }
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Library className="h-6 w-6" />
            Catálogos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Administra el nombre y el link de Drive de los catálogos que se
            asignan a las variantes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={openCreate}
            disabled={!canEdit}
            title={
              canEdit
                ? 'Agregar catálogo'
                : 'No tienes permiso para crear catálogos'
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            Nuevo catálogo
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled
            title="Próximamente: requiere integración con Google Drive y n8n"
          >
            <Upload className="mr-2 h-4 w-4" />
            Subir PDF (próximamente)
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Listado de catálogos</CardTitle>
            <CardDescription>
              {catalogsQuery.data?.data.length ?? 0} catálogos registrados
            </CardDescription>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre o link..."
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {catalogsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando catálogos...
            </div>
          ) : catalogsQuery.isError ? (
            <p className="py-8 text-sm text-rose-600">
              No se pudieron cargar los catálogos. Revisa la conexión con
              Altosa.
            </p>
          ) : catalogs.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No hay catálogos que coincidan con la búsqueda.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Catálogo</TableHead>
                  <TableHead>Link de Drive</TableHead>
                  <TableHead>Páginas</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {catalogs.map((catalog) => (
                  <TableRow key={catalog.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {catalogLabel(catalog)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            ID #{catalog.id}
                            {catalog.archivo ? ` · ${catalog.archivo}` : ''}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {catalog.driveUrl ? (
                        <a
                          href={catalog.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex max-w-[280px] items-center gap-1 text-sm font-medium text-blue-700 hover:underline dark:text-blue-300"
                        >
                          <span className="truncate">Abrir Drive</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Sin link
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {catalog.paginas ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={catalog.isActive ? 'success' : 'secondary'}>
                        {catalog.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title={
                          canEdit
                            ? 'Editar catálogo'
                            : 'No tienes permiso para editar catálogos'
                        }
                        disabled={!canEdit}
                        onClick={() => openEdit(catalog)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {!canEdit && (
            <p className="pt-3 text-xs text-muted-foreground">
              Solo los usuarios con permiso de actualización de productos pueden
              editar catálogos.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeDialog();
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <form onSubmit={handleSave} className="space-y-4">
            <DialogHeader>
              <DialogTitle>
                {dialogMode === 'create' ? 'Nuevo catálogo' : 'Editar catálogo'}
              </DialogTitle>
              <DialogDescription>
                {dialogMode === 'create'
                  ? 'Agrega un catálogo con su nombre y link de Google Drive.'
                  : 'Actualiza el nombre y el link de Google Drive del catálogo.'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="catalog-keyword">Nombre</Label>
              <Input
                id="catalog-keyword"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Ej: Catálogo General 2026"
                required={dialogMode === 'create'}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="catalog-drive-url">Link de Drive</Label>
              <Input
                id="catalog-drive-url"
                value={driveUrl}
                onChange={(event) => setDriveUrl(event.target.value)}
                placeholder="https://drive.google.com/..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="catalog-pages">Páginas</Label>
                <Input
                  id="catalog-pages"
                  type="number"
                  min={1}
                  value={paginas}
                  onChange={(event) => setPaginas(event.target.value)}
                  placeholder="Opcional"
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5 pb-1">
                <Label htmlFor="catalog-active">Activo</Label>
                <Switch
                  id="catalog-active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
              </div>
            </div>

            <div className="rounded-md border border-dashed border-gray-300 p-3 dark:border-slate-700">
              <Button
                type="button"
                variant="outline"
                disabled
                title="Próximamente: requiere integración con Google Drive y n8n"
                className="w-full"
              >
                <Upload className="mr-2 h-4 w-4" />
                Subir PDF (próximamente)
              </Button>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Por ahora el PDF se sube manualmente a Drive y aquí solo se
                actualiza el link.
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {dialogMode === 'create' ? 'Crear catálogo' : 'Guardar cambios'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
