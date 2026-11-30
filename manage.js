const $ = selector => {
    return document.querySelector(selector);
};

const manageStatus = $("#manageStatus");
const listingStatus = $("#listingStatus");

const manageForm = $("#manageForm");

const saveButton = $("#saveListingBtn");
const deactivateButton = $("#deactivateListingBtn");

let listingId = "";
let ownerToken = "";
let currentListing = null;

/* =====================================
   READ OWNER LINK
===================================== */

function readOwnerLink() {
    const fragment = window.location.hash.slice(1);

    if (!fragment) {
        return null;
    }

    const separator = fragment.indexOf(".");

    if (separator === -1) {
        return null;
    }

    const id = fragment.slice(0, separator);
    const token = fragment.slice(separator + 1);

    if (!id || !token) {
        return null;
    }

    return {
        id: decodeURIComponent(id),
        token: decodeURIComponent(token)
    };
}

/* =====================================
   STATUS MESSAGE
===================================== */

function showMessage(message, type = "info") {
    manageStatus.textContent = message;

    manageStatus.className =
        "manage-status " + type;
}

/* =====================================
   API REQUEST
===================================== */

async function ownerRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,

        headers: {
            "Content-Type": "application/json",

            "Authorization": "Bearer " + ownerToken,

            ...(options.headers || {})
        }
    });

    let result;

    try {
        result = await response.json();
    } catch {
        result = {};
    }

    if (!response.ok) {
        throw new Error(
            result.error ||
            "Request failed. Please try again."
        );
    }

    return result;
}

/* =====================================
   LOAD LISTING
===================================== */

async function loadListing() {
    if (!listingId || !ownerToken) {
        showMessage(
            "Invalid management link. Please use the complete link provided when you submitted your listing.",
            "error"
        );

        manageForm.style.display = "none";

        return;
    }

    try {
        showMessage(
            "Loading your listing...",
            "info"
        );

        const result = await ownerRequest(
            "/api/owner/listings/" +
            encodeURIComponent(listingId)
        );

        currentListing = result.item;

        fillForm(currentListing);

        listingStatus.textContent =
            "Status: " + currentListing.status;

        showMessage(
            "Your listing has been loaded.",
            "success"
        );

        if (
            currentListing.status === "rejected"
        ) {
            manageForm.style.display = "none";

            showMessage(
                "This listing was rejected. Please contact the administrator.",
                "error"
            );
        }

    } catch (error) {
        showMessage(
            error.message,
            "error"
        );

        manageForm.style.display = "none";
    }
}

/* =====================================
   FILL FORM
===================================== */

function fillForm(listing) {
    $("#title").value =
        listing.title || "";

    $("#category").value =
        listing.category || "construction";

    $("#model").value =
        listing.model || "";

    $("#location").value =
        listing.location || "";

    $("#price").value =
        listing.price || "";

    $("#rateType").value =
        listing.rateType || "day";

    $("#operator").value =
        listing.operator || "";

    $("#transport").value =
        listing.transport || "";

    $("#imageUrl").value =
        listing.imageUrl || "";

    $("#description").value =
        listing.description || "";

    $("#ownerName").value =
        listing.ownerName || "";

    $("#ownerPhone").value =
        listing.ownerPhone || "";
}

/* =====================================
   GET FORM DATA
===================================== */

function getFormData() {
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
    async event => {
        event.preventDefault();

        if (!manageForm.reportValidity()) {
            return;
        }

        saveButton.disabled = true;

        saveButton.textContent =
            "Saving...";

        try {
            const result = await ownerRequest(
                "/api/owner/listings/" +
                encodeURIComponent(listingId),
                {
                    method: "PATCH",

                    body: JSON.stringify(
                        getFormData()
                    )
                }
            );

            currentListing = result.item;

            listingStatus.textContent =
                "Status: " + currentListing.status;

            showMessage(
                "Changes saved. Your listing has been sent to the administrator for approval.",
                "success"
            );

        } catch (error) {
            showMessage(
                error.message,
                "error"
            );

        } finally {
            saveButton.disabled = false;

            saveButton.textContent =
                "Save Changes";
        }
    }
);

/* =====================================
   DEACTIVATE LISTING
===================================== */

deactivateButton.addEventListener(
    "click",
    async () => {
        const confirmed = window.confirm(
            "Are you sure you want to deactivate your listing?"
        );

        if (!confirmed) {
            return;
        }

        deactivateButton.disabled = true;

        deactivateButton.textContent =
            "Deactivating...";

        try {
            const result = await ownerRequest(
                "/api/owner/listings/" +
                encodeURIComponent(listingId) +
                "/deactivate",
                {
                    method: "POST",

                    body: JSON.stringify({})
                }
            );

            listingStatus.textContent =
                "Status: inactive";

            showMessage(
                result.message ||
                "Your listing has been deactivated.",
                "success"
            );

        } catch (error) {
            showMessage(
                error.message,
                "error"
            );

        } finally {
            deactivateButton.disabled = false;

            deactivateButton.textContent =
                "Deactivate Listing";
        }
    }
);

/* =====================================
   INITIALIZE
===================================== */

const ownerLink = readOwnerLink();

if (ownerLink) {
    listingId = ownerLink.id;
    ownerToken = ownerLink.token;

    loadListing();

} else {
    manageForm.style.display = "none";

    listingStatus.textContent =
        "Invalid link";

    showMessage(
        "The management link is incomplete or invalid.",
        "error"
    );
}