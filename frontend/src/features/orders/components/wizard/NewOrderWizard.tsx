// frontend/src/features/orders/components/wizard/NewOrderWizard.tsx

'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useCreateOrder, useLeadContacts } from '../../hooks/useOrders';
import { getOrderErrorMessage } from '../../utils/errors';
import type {
  KommoLeadContact,
  KommoLeadSearchItem,
  OrderCatalogProduct,
  OrderCatalogVariant,
  OrderDetailDto,
  SelectedOrderContact,
  SelectedOrderItem,
} from '../../types/order-api.types';
import { ContactsStep } from './ContactsStep';
import { LeadSearchStep } from './LeadSearchStep';
import { ProductsStep } from './ProductsStep';
import { WizardStepper, type NewOrderStepId } from './WizardStepper';

interface Props {
  onClose: () => void;
  onCreated?: (order: OrderDetailDto) => void;
}

function splitContactName(contact: KommoLeadContact): { firstName: string; lastName: string } {
  if (contact.firstName || contact.lastName) {
    return { firstName: contact.firstName ?? '', lastName: contact.lastName ?? '' };
  }
  const parts = contact.name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? contact.name,
    lastName: parts.slice(1).join(' '),
  };
}

function toSelectedContact(contact: KommoLeadContact): SelectedOrderContact {
  const { firstName, lastName } = splitContactName(contact);
  return {
    id: contact.id,
    firstName,
    lastName,
    name: `${firstName} ${lastName}`.trim() || contact.name,
    phone: contact.phone,
    email: contact.email,
    company: null,
    isMain: contact.isMain,
  };
}

export function NewOrderWizard({ onClose, onCreated }: Props) {
  const [step, setStep] = useState<NewOrderStepId>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<NewOrderStepId>(1);
  const [leadQuery, setLeadQuery] = useState('');
  const [selectedLead, setSelectedLead] = useState<KommoLeadSearchItem | null>(null);
  const [selectedContacts, setSelectedContacts] = useState<SelectedOrderContact[]>([]);
  const [items, setItems] = useState<SelectedOrderItem[]>([]);

  const contactsQuery = useLeadContacts(selectedLead?.id);
  const createOrder = useCreateOrder();

  const primaryContact =
    selectedContacts.find((contact) => contact.isMain) ?? selectedContacts[0] ?? null;

  const resetFlow = () => {
    setStep(1);
    setMaxReachedStep(1);
    setLeadQuery('');
    setSelectedLead(null);
    setSelectedContacts([]);
    setItems([]);
  };

  const handleSelectLead = (lead: KommoLeadSearchItem) => {
    setSelectedLead(lead);
    setSelectedContacts([]);
    setItems([]);
    setMaxReachedStep(1);
    setStep(1);
  };

  const handleClearLead = () => {
    setSelectedLead(null);
    setSelectedContacts([]);
    setItems([]);
    setMaxReachedStep(1);
  };

  const handleContinueWithoutLead = () => {
    setSelectedLead(null);
    setSelectedContacts((current) => {
      if (current.length > 0 && current[0]?.id === -1) {
        return current;
      }
      return [
        {
          id: -1,
          firstName: '',
          lastName: '',
          name: '',
          phone: null,
          email: null,
          company: null,
          isMain: true,
        },
      ];
    });
    setStep(2);
    setMaxReachedStep((current) => Math.max(current, 2) as NewOrderStepId);
  };

  const toggleContact = (contact: KommoLeadContact) => {
    setSelectedContacts((current) =>
      current.some((item) => item.id === contact.id)
        ? current.filter((item) => item.id !== contact.id)
        : [...current, toSelectedContact(contact)]
    );
  };

  const updateContact = (
    contactId: number,
    patch: Partial<Pick<SelectedOrderContact, 'firstName' | 'lastName' | 'email' | 'phone' | 'company'>>
  ) => {
    setSelectedContacts((current) =>
      current.map((contact) => {
        if (contact.id !== contactId) {
          return contact;
        }
        const next = { ...contact, ...patch };
        return {
          ...next,
          name: `${next.firstName} ${next.lastName}`.trim() || (contactId === -1 ? '' : contact.name),
        };
      })
    );
  };

  const addItem = (
    product: OrderCatalogProduct,
    variant: OrderCatalogVariant,
    quantity: number,
    originNote?: string
  ) => {
    const itemId = `${product.id}-${variant.id}`;
    setItems((current) => {
      const existing = current.find((item) => item.id === itemId);
      if (existing) {
        return current.map((item) =>
          item.id === itemId
            ? {
                ...item,
                quantity: Math.min(
                  item.variant.stock,
                  item.quantity + quantity
                ),
                ...(originNote ? { originNote } : {}),
              }
            : item
        );
      }
      return [
        ...current,
        {
          id: itemId,
          product,
          variant,
          quantity: Math.min(variant.stock, quantity),
          ...(originNote ? { originNote } : {}),
        },
      ];
    });
  };

  const updateItemQuantity = (itemId: string, quantity: number) => {
    setItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? {
              ...item,
              quantity: Math.max(1, Math.min(item.variant.stock, quantity)),
            }
          : item
      )
    );
  };

  const removeItem = (itemId: string) => {
    setItems((current) => current.filter((item) => item.id !== itemId));
  };

  const handleCreate = () => {
    if (items.length === 0) {
      return;
    }

    const primary = primaryContact;
    const customerName =
      primary?.name.trim() || selectedLead?.name || selectedLead?.code || '';
    if (!selectedLead && !customerName) {
      return;
    }

    const leadPayload = selectedLead
      ? {
          id: String(selectedLead.id),
          code: selectedLead.code,
          name: selectedLead.name || selectedLead.code,
        }
      : {
          id: `MANUAL-${Date.now()}`,
          code: 'SIN-LEAD',
          name: customerName,
        };

    const validContacts = selectedContacts.filter((contact) => contact.name.trim());

    createOrder.mutate(
      {
        lead: leadPayload,
        customer: {
          name: customerName,
          ...(primary?.email ? { email: primary.email } : {}),
          ...(primary?.phone ? { phone: primary.phone } : {}),
          ...(primary?.name.trim() ? { contactName: primary.name.trim() } : {}),
          ...(primary?.phone ? { contactPhone: primary.phone } : {}),
        },
        contacts: validContacts.map((contact) => ({
          id: String(contact.id),
          name: contact.name.trim(),
          ...(contact.phone ? { phone: contact.phone } : {}),
          ...(contact.email ? { email: contact.email } : {}),
          ...(contact.company ? { company: contact.company } : {}),
          isMain: contact.id === primary?.id,
        })),
        channel: selectedLead ? 'Kommo CRM' : 'Directo',
        items: items.map((item) => ({
          altosaProductId: String(item.product.id),
          altosaVariantId: String(item.variant.id),
          productSku: item.product.sku ?? `ALT-${item.product.id}`,
          variantSku: item.variant.sku,
          productName: item.product.name,
          variantName: item.variant.name,
          ...(item.product.productLine ? { productLine: item.product.productLine } : {}),
          ...(item.variant.imageUrl ? { imageUrl: item.variant.imageUrl } : {}),
          quantity: item.quantity,
          unitPrice: item.variant.price,
          discountPercent: 0,
          taxRate: item.variant.taxRate,
          ...(item.originNote ? { notes: item.originNote } : {}),
        })),
      },
      {
        onSuccess: (order) => {
          toast.success(`Pedido #${order.number} creado`);
          onCreated?.(order);
          resetFlow();
          onClose();
        },
        onError: (error) => {
          toast.error(getOrderErrorMessage(error, 'No se pudo crear el pedido.'));
        },
      }
    );
  };

  const contactsAvailable = contactsQuery.data?.length ?? 0;
  const canContinueContacts = selectedLead
    ? !contactsQuery.isLoading &&
      !contactsQuery.isError &&
      (contactsAvailable === 0 || selectedContacts.length > 0)
    : Boolean(primaryContact && (primaryContact.firstName.trim() || primaryContact.name.trim()));

  return (
    <div className="flex min-h-full flex-col">
      <header className="px-6 pb-4 pr-14 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
          Nuevo pedido
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
          Busca el Lead de Kommo, selecciona los contactos y agrega productos del catálogo.
        </p>
      </header>

      <div className="space-y-4 px-6 pb-6">
        <WizardStepper
          currentStep={step}
          maxReachedStep={maxReachedStep}
          onStepClick={(target) => setStep(target)}
        />

        {step === 1 && (
          <LeadSearchStep
            query={leadQuery}
            onQueryChange={setLeadQuery}
            selectedLead={selectedLead}
            onSelect={handleSelectLead}
            onClear={handleClearLead}
          />
        )}

        {step === 2 && (
          <ContactsStep
            lead={selectedLead}
            contacts={contactsQuery.data ?? []}
            selectedContacts={selectedContacts}
            isLoading={contactsQuery.isLoading}
            isError={contactsQuery.isError}
            error={contactsQuery.error}
            onToggle={toggleContact}
            onUpdate={updateContact}
            onRetry={() => void contactsQuery.refetch()}
          />
        )}

        {step === 3 && (
          <ProductsStep
            items={items}
            onAddItem={addItem}
            onUpdateQuantity={updateItemQuantity}
            onRemoveItem={removeItem}
          />
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
        {step === 1 ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={handleContinueWithoutLead}
                className="gap-2"
              >
                Continuar sin Lead
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                disabled={!selectedLead}
                onClick={() => {
                  setStep(2);
                  setMaxReachedStep((current) => Math.max(current, 2) as NewOrderStepId);
                }}
                className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar a contactos
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <Button variant="ghost" onClick={() => setStep(1)} className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Volver al Lead
            </Button>
            <Button
              disabled={!canContinueContacts}
              onClick={() => {
                setStep(3);
                setMaxReachedStep((current) => Math.max(current, 3) as NewOrderStepId);
              }}
              className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Continuar a productos
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setStep(2)} className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Volver a contactos
            </Button>
            <Button
              disabled={items.length === 0 || createOrder.isPending}
              onClick={handleCreate}
              className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              {createOrder.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShoppingCart className="h-4 w-4" />
              )}
              {createOrder.isPending ? 'Creando pedido...' : 'Crear pedido'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
