"use strict";

const $ = (selector) => document.querySelector(selector);

const manageForm = $("#manageForm");
const manageMessage = $("#manageMessage");

const saveListingBtn = $("#saveListingBtn");
const deactivateListingBtn = $("#deactivateListingBtn");

let listingId = "";
let ownerToken = "";

let currentListing = null;

/* =====================================
   MESSAGE
===================================== */

function showManageMessage(message, type = "") {
    manageMessage.textContent = message;

    manageMessage.className = "manage-message";

    if (type) {
        manageMessage.classList.add(type);
    }
}

/* =====================================
   OWNER LINK
===================================== */

function readOwnerLink() {
    const hash = window.location.hash.slice(1);

    if (!hash) {
        throw new Error(
            "Owner management link is missing. Please open the private link received after listing submission."
        );
    }

    const separatorIndex = hash.indexOf(".");

    if (separatorIndex === -1) {
        throw new Error(
            "Invalid management link. Please use the complete private link."
        );
    }

    listingId = decodeURIComponent(
        hash.slice(0, separatorIndex)
    );

    ownerToken = decodeURIComponent(
        hash.slice(separatorIndex + 1)
    );

    if (!listingId || !ownerToken) {
        throw new Error(
            "Invalid owner link. Please use the complete private link."
        );
    }
}

/* =====================================
   API REQUEST
===================================== */

async function ownerRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,

        headers: {
            "Content-Type": "application/json",

            "Authorization": `Bearer ${ownerToken}`,

            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.error ||
            data.message ||
            "Request failed. Please try again."
        );
    }

    return data;
}

/* =====================================
   LOAD LISTING
===================================== */

async function loadOwnerListing() {
    try {
        readOwnerLink();

        showManageMessage(
            "Loading your machine listing..."
        );

        const data = await ownerRequest(
            `/api/owner/listings/${encodeURIComponent(listingId)}`
        );

        currentListing =
            data.item ||
            data.listing ||
            data.machine ||
            data.data ||
            null;

        if (!currentListing) {
            throw new Error(
                "Listing information was not returned by the server."
            );
        }

        fillManageForm(currentListing);

        manageForm.hidden = false;

        showManageMessage(
            "Your listing has been loaded successfully.",
            "success"
        );

    } catch (error) {
        manageForm.hidden = true;

        showManageMessage(
            error.message ||
            "Unable to load your listing.",
            "error"
        );
    }
}

/* =====================================
   FILL FORM
===================================== */

function fillManageForm(machine) {
    $("#title").value = machine.title || "";

    $("#category").value =
        machine.category || "construction";

    $("#model").value = machine.model || "";

    $("#location").value = machine.location || "";

    $("#price").value = machine.price || "";

    $("#rateType").value =
        machine.rateType || "day";

    $("#operator").value =
        String(machine.operator || "yes").toLowerCase();

    $("#transport").value =
        String(machine.transport || "no").toLowerCase();

    $("#imageUrl").value =
        machine.imageUrl || machine.image || "";

    $("#description").value =
        machine.description || "";

    $("#ownerName").value =
        machine.ownerName || "";

    $("#ownerPhone").value =
        machine.ownerPhone || "";
}

/* =====================================
   FORM DATA
===================================== */

function getManageFormData() {
    return {
        title: $("#title").value.trim(),

        category: $("#category").value,

        model: $("#model").value.trim(),

        location: $("#location").value.trim(),

        price: Number($("#price").value),

        rateType: $("#rateType").value,

        operator: $("#operator").value,

        transport: $("#transport").value,

        imageUrl: $("#imageUrl").value.trim(),

        description: $("#description").value.trim(),

        ownerName: $("#ownerName").value.trim(),

        ownerPhone: $("#ownerPhone").value.trim()
    };
}

/* =====================================
   SAVE LISTING
===================================== */

manageForm.addEventListener(
    "submit",
    async (event) => {
        event.preventDefault();

        if (!manageForm.reportValidity()) {
            return;
        }

        const formData = getManageFormData();

        if (!formData.title) {
            showManageMessage(
                "Please enter the machine title.",
                "error"
            );

            return;
        }

        if (!formData.location) {
            showManageMessage(
                "Please enter the machine location.",
                "error"
            );

            return;
        }

        if (!formData.price || formData.price <= 0) {
            showManageMessage(
                "Please enter a valid machine price.",
                "error"
            );

            return;
        }

        saveListingBtn.disabled = true;

        saveListingBtn.textContent = "Saving...";

        deactivateListingBtn.disabled = true;

        try {
            const data = await ownerRequest(
                `/api/owner/listings/${encodeURIComponent(listingId)}`,
                {
                    method: "PATCH",

                    body: JSON.stringify(formData)
                }
            );

            showManageMessage(
                data.message ||
                "Changes saved. Your listing may require admin approval before appearing publicly.",
                "success"
            );

            if (data.item || data.listing || data.machine) {
                currentListing =
                    data.item ||
                    data.listing ||
                    data.machine;
            }

        } catch (error) {
            showManageMessage(
                error.message ||
                "Unable to save changes.",
                "error"
            );

        } finally {
            saveListingBtn.disabled = false;

            saveListingBtn.textContent = "Save Changes";

            deactivateListingBtn.disabled = false;
        }
    }
);

/* =====================================
   DEACTIVATE LISTING
===================================== */

deactivateListingBtn.addEventListener(
    "click",
    async () => {
        const confirmed = window.confirm(
            "Are you sure you want to deactivate this machine listing?"
        );

        if (!confirmed) {
            return;
        }

        deactivateListingBtn.disabled = true;

        deactivateListingBtn.textContent =
            "Deactivating...";

        saveListingBtn.disabled = true;

        try {
            const data = await ownerRequest(
                `/api/owner/listings/${encodeURIComponent(listingId)}/deactivate`,
                {
                    method: "POST",

                    body: JSON.stringify({})
                }
            );

            showManageMessage(
                data.message ||
                "Your machine listing has been deactivated.",
                "success"
            );

            manageForm.hidden = true;

        } catch (error) {
            showManageMessage(
                error.message ||
                "Unable to deactivate listing.",
                "error"
            );

            deactivateListingBtn.disabled = false;

            deactivateListingBtn.textContent =
                "Deactivate Listing";

            saveListingBtn.disabled = false;
        }
    }
);

/* =====================================
   INITIAL LOAD
===================================== */

loadOwnerListing();