#!/usr/bin/env bash
# Create the Azure VM for the ChequeVerify backend (Git Bash on Windows or any shell with the Azure CLI, after `az login`).
#
#   LABEL=chequeverify-<something-unique> bash frontend/deployment/azure/provision.sh check     # read-only: offer, spending limit, quota
#   LABEL=chequeverify-<something-unique> bash frontend/deployment/azure/provision.sh create    # creates resources (uses credit)
#   bash frontend/deployment/azure/provision.sh setup    # copies this folder to the VM and runs vm_setup.sh
#   bash frontend/deployment/azure/provision.sh stop     # deallocate: compute billing stops (disk and IP still cost a little)
#   bash frontend/deployment/azure/provision.sh delete   # removes everything in the resource group
#
# Size: Standard_B2als_v2 (2 vCPU AMD, 4 GiB, burstable, current generation). Measured peak memory on the laptop was
# 876 MB, so 4 GiB leaves room for the OS and nginx. Retail price on 2026-11-30 (prices.azure.com, East US, Linux):
# 0.0376 USD/hour, about 27 USD/month, paid from the Azure for Students credit.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RG="${RG:-chequeverify-rg}"
VM="${VM:-chequeverify-vm}"
LOCATION="${LOCATION:-eastus}"
SIZE="${SIZE:-Standard_B2als_v2}"
ADMIN="${ADMIN:-azureuser}"

case "${1:-}" in
check)
  az account show --query "{subscription:name, id:id, state:state, user:user.name}" -o table
  SUB=$(az account show --query id -o tsv)
  echo "Offer and spending limit (Azure for Students should show AzureForStudents and spendingLimit On):"
  az rest --method get --url "https://management.azure.com/subscriptions/$SUB?api-version=2022-12-01" \
    --query "{quotaId:subscriptionPolicies.quotaId, spendingLimit:subscriptionPolicies.spendingLimit, state:state}" -o table
  echo "Regions this subscription may use (student subscriptions often have an allowed-locations policy):"
  az policy assignment list --query "[].{name:displayName, locations:parameters.listOfAllowedLocations.value}" -o json
  echo "Is $SIZE available in $LOCATION?"
  az vm list-skus -l "$LOCATION" --size "$SIZE" --resource-type virtualMachines --query "[].{name:name, restrictions:restrictions[].reasonCode}" -o table
  az vm list-usage -l "$LOCATION" --query "[?contains(name.value,'BASv2') || name.value=='cores'].{name:localName, used:currentValue, limit:limit}" -o table
  ;;
create)
  : "${LABEL:?set LABEL to a DNS label, e.g. chequeverify-ab12}"
  MYIP=$(curl -fs https://api.ipify.org)
  az group create -n "$RG" -l "$LOCATION" -o none
  az vm create -g "$RG" -n "$VM" -l "$LOCATION" --size "$SIZE" \
    --image Canonical:ubuntu-24_04-lts:server:latest --admin-username "$ADMIN" --generate-ssh-keys \
    --public-ip-sku Standard --public-ip-address-dns-name "$LABEL" --nsg-rule NONE \
    --os-disk-size-gb 30 --storage-sku StandardSSD_LRS -o table
  NSG="${VM}NSG"
  az network nsg rule create -g "$RG" --nsg-name "$NSG" -n ssh-from-my-ip --priority 100 --protocol Tcp \
    --destination-port-ranges 22 --source-address-prefixes "$MYIP/32" -o none
  az network nsg rule create -g "$RG" --nsg-name "$NSG" -n http --priority 110 --protocol Tcp --destination-port-ranges 80 -o none
  az network nsg rule create -g "$RG" --nsg-name "$NSG" -n https --priority 120 --protocol Tcp --destination-port-ranges 443 -o none
  az vm show -d -g "$RG" -n "$VM" --query "{fqdn:fqdns, ip:publicIps, size:hardwareProfile.vmSize}" -o table
  ;;
setup)
  FQDN=$(az vm show -d -g "$RG" -n "$VM" --query fqdns -o tsv)
  ssh -o StrictHostKeyChecking=accept-new "$ADMIN@$FQDN" "mkdir -p ~/deploy"
  scp "$HERE"/{vm_setup.sh,runtime_files.json,requirements-runtime.txt,chequeverify.service,nginx-chequeverify.conf,measure_load.py} "$ADMIN@$FQDN:~/deploy/"
  ssh "$ADMIN@$FQDN" "sudo bash ~/deploy/vm_setup.sh backend && sudo FQDN=$FQDN bash ~/deploy/vm_setup.sh gateway"
  ;;
stop)   az vm deallocate -g "$RG" -n "$VM" ;;
start)  az vm start -g "$RG" -n "$VM" ;;
delete) az group delete -n "$RG" ;;
*) sed -n '2,12p' "$0"; exit 1 ;;
esac
