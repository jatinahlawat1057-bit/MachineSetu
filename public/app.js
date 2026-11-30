const $ = (selector) => {
    return document.querySelector(selector);
};

const machineGrid = $("#machineGrid");
const demoNotice = $("#demoNotice");

let machines = [];
let usingDemoData = false;

const categoryNames = {
    construction: "Construction",
    handling: "Material Handling",
    industrial: "Industrial"
};

const categoryIcons = {
    construction: "🚜",
    handling: "🏗️",
    industrial: "⚙️"
};

/* =====================================
   SAMPLE PREVIEW DATA
   Not real rental listings
===================================== */

const sampleMachines = [
    {
        id: "demo-1",
        title: "JCB 3DX Backhoe Loader",
        category: "construction",
        location: "Rohtak, Haryana",
        price: 5500,
        rateType: "day",
        model: "JCB 3DX",
        operator: "On request",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    },

    {
        id: "demo-2",
        title: "3 Ton Diesel Forklift",
        category: "handling",
        location: "Panipat, Haryana",
        price: 2800,
        rateType: "day",
        model: "3T Forklift",
        operator: "On request",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    },

    {
        id: "demo-3",
        title: "125 KVA Diesel Generator",
        category: "industrial",
        location: "Rewari, Haryana",
        price: 3500,
        rateType: "day",
        model: "125 KVA",
        operator: "On request",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    },

    {
        id: "demo-4",
        title: "25 Ton Mobile Crane",
        category: "construction",
        location: "Gurugram, Haryana",
        price: 18000,
        rateType: "day",
        model: "25T Crane",
        operator: "On request",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    },

    {
        id: "demo-5",
        title: "Industrial Air Compressor",
        category: "industrial",
        location: "Delhi",
        price: 2200,
        rateType: "day",
        model: "Industrial",
        operator: "Not included",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    },

    {
        id: "demo-6",
        title: "Heavy Duty Excavator",
        category: "construction",
        location: "Bahadurgarh, Haryana",
        price: 9500,
        rateType: "day",
        model: "Excavator",
        operator: "On request",
        transport: "Extra",
        description: "",
        imageUrl: "",
        isDemo: true
    }
];

/* =====================================
   HELPERS
===================================== */

function escapeHTML(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

function showToast(message) {
    const toast = $("#toast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 4000);
}

function getRateLabel(rateType) {
    const labels = {
        day: "/ day",
        week: "/ week",
        month: "/ month"
    };

    return labels[rateType] || "/ day";
}

/* =====================================
   FILTERS
===================================== */

function getSearchParams() {
    return {
        q: $("#searchQuery").value.trim(),
        category: $("#searchCategory").value,
        location: $("#searchLocation").value.trim()
    };
}

function filterSampleMachines(params) {
    return sampleMachines.filter(machine => {

        const query = params.q.toLowerCase();
        const location = params.location.toLowerCase();

        const searchable = [
            machine.title,
            machine.model,
            machine.location,
            machine.category
        ].join(" ").toLowerCase();

        const matchesQuery =
            !query || searchable.includes(query);

        const matchesCategory =
            !params.category ||
            machine.category === params.category;

        const matchesLocation =
            !location ||
            machine.location.toLowerCase().includes(location);

        return (
            matchesQuery &&
            matchesCategory &&
            matchesLocation
        );
    });
}

/* =====================================
   LOAD MACHINES
===================================== */

async function loadMachines() {
    machineGrid.innerHTML = `
        <div class="loading-card">
            Loading machines...
        </div>
    `;

    const params = getSearchParams();

    const queryParams = new URLSearchParams();

    if (params.q) {
        queryParams.set("q", params.q);
    }

    if (params.category) {
        queryParams.set("category", params.category);
    }

    if (params.location) {
        queryParams.set("location", params.location);
    }

    try {
        const response = await fetch(
            "/api/machines?" + queryParams.toString()
        );

        if (!response.ok) {
            throw new Error("Unable to load machines.");
        }

        const data = await response.json();

        const realMachines = Array.isArray(data.items)
            ? data.items
            : [];

        if (realMachines.length > 0) {
            machines = realMachines;
            usingDemoData = false;
        } else {
            machines = filterSampleMachines(params);
            usingDemoData = true;
        }

    } catch (error) {
        machines = filterSampleMachines(params);
        usingDemoData = true;
    }

    demoNotice.classList.toggle(
        "hidden",
        !usingDemoData
    );

    renderMachines();
}

/* =====================================
   RENDER MACHINE CARDS
===================================== */

function renderMachines() {
    if (!machines.length) {
        machineGrid.innerHTML = `
            <div class="empty-state">
                <h3>No machines found</h3>
                <p>
                    Try changing your search or location.
                </p>
            </div>
        `;

        return;
    }

    machineGrid.innerHTML = machines.map(machine => {

        const category = categoryNames[
            machine.category
        ] || "Equipment";

        const icon = categoryIcons[
            machine.category
        ] || "⚙️";

        const image = machine.imageUrl
            ? `
                <img
                    src="${escapeHTML(machine.imageUrl)}"
                    alt="${escapeHTML(machine.title)}"
                    loading="lazy"
                    referrerpolicy="no-referrer"
                >
            `
            : `
                <span class="machine-emoji">
                    ${icon}
                </span>
            `;

        const badge = machine.isDemo
            ? "Sample"
            : "Verified Listing";

        return `
            <article class="machine-card">

                <div class="machine-image">

                    <span class="machine-badge">
                        ${badge}
                    </span>

                    ${image}

                </div>

                <div class="machine-info">

                    <div class="machine-category">
                        ${escapeHTML(category)}
                    </div>

                    <h3>
                        ${escapeHTML(machine.title)}
                    </h3>

                    <div class="machine-location">
                        📍 ${escapeHTML(machine.location)}
                    </div>

                    <div class="machine-specs">

                        <span>
                            ${escapeHTML(machine.model || "Model on request")}
                        </span>

                        <span>
                            Operator: ${escapeHTML(machine.operator || "On request")}
                        </span>

                        <span>
                            Transport: ${escapeHTML(machine.transport || "On request")}
                        </span>

                    </div>

                    <div class="machine-bottom">

                        <div class="machine-price">
                            ₹${formatPrice(machine.price)}
                            <small>
                                ${getRateLabel(machine.rateType)}
                            </small>
                        </div>

                        <button
                            class="machine-contact"
                            data-machine-id="${escapeHTML(machine.id)}"
                        >
                            ${machine.isDemo
                                ? "Preview"
                                : "WhatsApp Owner"}
                        </button>

                    </div>

                </div>

            </article>
        `;

    }).join("");

    document.querySelectorAll(
        ".machine-contact"
    ).forEach(button => {

        button.addEventListener("click", () => {
            contactMachineOwner(
                button.dataset.machineId
            );
        });

    });
}

/* =====================================
   CONTACT MACHINE OWNER
===================================== */

function contactMachineOwner(machineId) {
    const machine = machines.find(
        item => item.id === machineId
    );

    if (!machine) {
        showToast("Machine listing not found.");
        return;
    }

    if (machine.isDemo) {
        showToast(
            "This is a sample listing. Real owner contact is not available."
        );

        return;
    }

    if (!machine.ownerPhone) {
        showToast(
            "Owner contact is not available for this listing."
        );

        return;
    }

    const message = encodeURIComponent(
        "Hello, I found your " +
        machine.title +
        " listing on MachineSetu. I am interested in renting this machine. Please share availability and rental terms."
    );

    const whatsappURL =
        "https://wa.me/" +
        machine.ownerPhone +
        "?text=" +
        message;

    window.open(
        whatsappURL,
        "_blank",
        "noopener,noreferrer"
    );
}

/* =====================================
   CATEGORY FILTER
===================================== */

document.querySelectorAll(
    ".category-card"
).forEach(card => {

    card.addEventListener("click", () => {

        $("#searchCategory").value =
            card.dataset.category;

        loadMachines();

        document.querySelector(
            "#machines"
        ).scrollIntoView({
            behavior: "smooth"
        });

    });

});

/* =====================================
   SEARCH FORM
===================================== */

$("#searchForm").addEventListener(
    "submit",
    event => {
        event.preventDefault();
        loadMachines();
    }
);

/* =====================================
   CLEAR FILTERS
===================================== */

$("#clearFiltersBtn").addEventListener(
    "click",
    () => {

        $("#searchQuery").value = "";
        $("#searchCategory").value = "";
        $("#searchLocation").value = "";

        loadMachines();

    }
);

/* =====================================
   LISTING MODAL
===================================== */

const listingModal = $("#listingModal");

function openListingModal() {
    listingModal.classList.add("show");
    document.body.style.overflow = "hidden";
}

function closeListingModal() {
    listingModal.classList.remove("show");
    document.body.style.overflow = "";
}

$("#openListingBtn").addEventListener(
    "click",
    openListingModal
);

$("#heroListBtn").addEventListener(
    "click",
    openListingModal
);

$("#ownerListBtn").addEventListener(
    "click",
    openListingModal
);

$("#footerListBtn").addEventListener(
    "click",
    event => {
        event.preventDefault();
        openListingModal();
    }
);

$("#closeListingModal").addEventListener(
    "click",
    closeListingModal
);

listingModal.addEventListener(
    "click",
    event => {

        if (event.target === listingModal) {
            closeListingModal();
        }

    }
);

document.addEventListener(
    "keydown",
    event => {

        if (event.key === "Escape") {
            closeListingModal();
        }

    }
);

/* =====================================
   SUBMIT MACHINE LISTING
===================================== */

$("#listingForm").addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        const submitButton =
            event.target.querySelector(
                'button[type="submit"]'
            );

        submitButton.disabled = true;
        submitButton.textContent = "Submitting...";

        const payload = {
            ownerName: $("#ownerName").value.trim(),
            ownerPhone: $("#ownerPhone").value.trim(),

            title: $("#machineTitle").value.trim(),
            category: $("#machineCategory").value,
            location: $("#machineLocation").value.trim(),

            price: Number($("#machinePrice").value),
            rateType: $("#rateType").value,

            model: $("#machineModel").value.trim(),
            operator: $("#machineOperator").value,
            transport: $("#machineTransport").value,

            imageUrl: $("#machineImage").value.trim(),
            description: $("#machineDescription").value.trim(),

            phoneConsent: $("#phoneConsent").checked
        };

        try {
            const response = await fetch(
                "/api/machines",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify(payload)
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Listing submission failed."
                );
            }

            /* =====================================
               CREATE OWNER MANAGEMENT LINK
            ===================================== */

            if (
                !data.listingId ||
                !data.ownerManageToken
            ) {
                throw new Error(
                    "Listing submitted, but the management link could not be generated. Please contact the administrator."
                );
            }

            const manageLink =
                window.location.origin +
                "/manage.html#" +
                encodeURIComponent(data.listingId) +
                "." +
                encodeURIComponent(data.ownerManageToken);

            /* =====================================
               SHOW OWNER MANAGEMENT LINK
            ===================================== */

            window.prompt(
                "Listing submitted successfully!\n\n" +
                "Your listing will appear after admin approval.\n\n" +
                "IMPORTANT: Save this private Manage Listing link.\n" +
                "Anyone with this link can manage your listing.\n\n" +
                "Copy and save this link:",
                manageLink
            );

            showToast(
                "Listing submitted successfully. Save your Manage Listing link."
            );

            $("#listingForm").reset();

            closeListingModal();

        } catch (error) {
            showToast(
                error.message ||
                "Unable to submit listing. Please try again."
            );

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Submit Listing";
        }

    }
);

/* =====================================
   FOOTER YEAR
===================================== */

$("#year").textContent =
    new Date().getFullYear();

/* =====================================
   INITIAL LOAD
===================================== */

loadMachines();