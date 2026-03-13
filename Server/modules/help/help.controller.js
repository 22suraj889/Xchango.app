// ─── Help Controller ───────────────────────────────────────

const getHelp = async (req, res) => {
  res.json({
    success: true,
    help: {
      supportEmail: "support@xchango.app",
      feedbackEmail: "feedback@xchango.app",
      website: "https://xchango.app",
      faq: [
        {
          question: "How do I exchange an item?",
          answer:
            "Browse available items, select one you like, and click 'Exchange'. Choose an item of yours to offer in return. The item owner will receive a notification and can accept or decline your request.",
        },
        {
          question: "Is Xchango free to use?",
          answer:
            "Yes! Xchango is completely free. We believe in making exchange accessible to everyone.",
        },
        {
          question: "How does the distance filter work?",
          answer:
            "You can filter items by distance (in kilometers) from your current location. This helps you find items nearby for easier exchange.",
        },
        {
          question: "How do I communicate with other users?",
          answer:
            "Once an exchange is accepted, a chat is automatically created between you and the other user. You can discuss details like meeting place and time.",
        },
        {
          question: "Can I delete my account?",
          answer:
            "To delete your account, please contact us at support@xchango.app and we'll handle it for you.",
        },
      ],
      contactMethods: [
        {
          type: "email",
          value: "support@xchango.app",
          label: "Email Support",
        },
      ],
    },
  });
};

const getAbout = async (req, res) => {
  res.json({
    success: true,
    about: {
      appName: "Xchango",
      version: "1.0.0",
      tagline: "Your trusted platform for exchanging unused items.",
      description:
        "Xchango is a mobile application that connects people who want to exchange items they no longer need. Instead of letting unused items collect dust, trade them with others in your community. It's simple, free, and eco-friendly.",
      features: [
        {
          title: "Easy Item Listing",
          description:
            "Post your items with photos, description, and location in just a few taps.",
        },
        {
          title: "Location-Based Search",
          description:
            "Find items near you using our distance filter. Exchange locally for convenience.",
        },
        {
          title: "Secure Exchange Requests",
          description:
            "Send and receive exchange requests with full control. Accept or decline at your pace.",
        },
        {
          title: "Real-Time Chat",
          description:
            "Chat with exchange partners in real-time to discuss details and arrange meetups.",
        },
        {
          title: "Notifications",
          description:
            "Stay updated with instant notifications for new exchange requests and messages.",
        },
      ],
      developers: "Suraj and Abhijeet",
      license: "ISC",
    },
  });
};

module.exports = { getHelp, getAbout };
